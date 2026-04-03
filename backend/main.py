import os
import io
import cv2
import numpy as np
import uvicorn
import face_recognition
from concurrent.futures import ThreadPoolExecutor
from typing import List, Optional
from pydantic import BaseModel
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google.oauth2 import service_account
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload
from PIL import Image
import requests
import threading
import pillow_heif
pillow_heif.register_heif_opener()

vision_lock = threading.Lock()

app = FastAPI(title="FindMe.ai Backend")

# Enable CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configuration
SERVICE_ACCOUNT_FILE = "service_account.json"
CLIENT_SECRET_FILE = "credentials.json"
TOKEN_FILE = "token.json"
SCOPES = ['https://www.googleapis.com/auth/drive.readonly']

class MatchResult(BaseModel):
    file_id: str
    file_name: str
    thumbnail_link: Optional[str]
    web_view_link: str

def get_drive_creds():
    """Returns Google Drive credentials."""
    creds = None
    
    # Path B: OAuth2 (Token)
    if os.path.exists(TOKEN_FILE):
        creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    
    # If no valid token, check for Service Account
    if not creds:
        if os.path.exists(SERVICE_ACCOUNT_FILE):
            # Path A: Service Account
            creds = service_account.Credentials.from_service_account_file(
                SERVICE_ACCOUNT_FILE, scopes=SCOPES)
        elif os.path.exists(CLIENT_SECRET_FILE):
             # Path B (Initial Login): Get credentials via browser popup
             flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET_FILE, SCOPES)
             creds = flow.run_local_server(port=0)
             # Save the credentials for the next run
             with open(TOKEN_FILE, 'w') as token:
                 token.write(creds.to_json())
    
    if not creds:
        raise HTTPException(
            status_code=500, 
            detail="No Authentication method found. Please provide 'service_account.json' (Path A) or 'credentials.json' (Path B)."
        )
    
    return creds

def list_drive_images(service, folder_id: str) -> List[dict]:
    """Recursively lists all image files in a folder."""
    files = []
    
    # Query for images
    query = f"'{folder_id}' in parents and (mimeType contains 'image/') and trashed = false"
    items = service.files().list(q=query, fields="files(id, name, thumbnailLink, webViewLink, mimeType)").execute().get('files', [])
    files.extend(items)
    
    # Query for sub-folders to recurse
    folder_query = f"'{folder_id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    sub_folders = service.files().list(q=folder_query, fields="files(id)").execute().get('files', [])
    
    for sub_folder in sub_folders:
        files.extend(list_drive_images(service, sub_folder['id']))
        
    return files

def process_image(creds, img_data: dict, reference_encoding) -> Optional[dict]:
    """Downloads an image (using thumbnail for max speed), detects faces, and compares."""
    file_id = img_data['id']
    file_name = img_data['name']
    
    try:
        print(f"Scanning target photo: {file_name}...")
        
        img_bytes = None
        thumbnail_link = img_data.get('thumbnailLink')
        
        # Super-Fast Path: Use pre-generated thumbnail if available
        if thumbnail_link:
            fast_link = thumbnail_link.replace('=s220', '=s1000')
            try:
                resp = requests.get(fast_link)
                if resp.status_code == 200:
                    img_bytes = resp.content
            except Exception:
                pass
                
        # Fallback: Slow full download
        if not img_bytes:
            service = build('drive', 'v3', credentials=creds)
            request = service.files().get_media(fileId=file_id)
            fh = io.BytesIO()
            downloader = MediaIoBaseDownload(fh, request)
            done = False
            while not done:
                _, done = downloader.next_chunk()
            img_bytes = fh.getvalue()
        
        # Load image with PIL
        img = Image.open(io.BytesIO(img_bytes))
        
        # Fast optimization: Resize down to max 1000px for accurate scanning
        max_size = 1000
        if max(img.size) > max_size:
            ratio = max_size / float(max(img.size))
            img = img.resize((int(img.size[0] * ratio), int(img.size[1] * ratio)), Image.Resampling.LANCZOS)
        
        # Convert to numpy array for face_recognition
        img_np = np.array(img.convert('RGB'))
        
        # Vision: Find faces (Default 1 upsample hop for far-away faces)
        # Use a global lock to prevent Mac Accelerate/BLAS from crashing C++ dlib during heavy concurrency
        with vision_lock:
            face_locations = face_recognition.face_locations(img_np, number_of_times_to_upsample=1)
            face_encodings = face_recognition.face_encodings(img_np, face_locations)
        
        # Logic: Compare faces (Euclidean distance standard tolerance 0.6)
        for encoding in face_encodings:
            with vision_lock:
                matches = face_recognition.compare_faces([reference_encoding], encoding, tolerance=0.6)
            if any(matches):
                return {"match": True}
                
        return None
    except Exception as e:
        print(f"Error processing file {file_id}: {e}")
        return None

@app.post("/scan", response_model=List[MatchResult])
async def scan_drive(folder_id: str, selfie: UploadFile = File(...)):
    """Entry point for matching a selfie against a Drive folder."""
    # 1. Load selfie and get encoding
    selfie_bytes = await selfie.read()
    try:
        selfie_img = face_recognition.load_image_file(io.BytesIO(selfie_bytes))
    except Exception as e:
        raise HTTPException(
            status_code=400, 
            detail=f"Invalid image format. Could not process your selfie: {str(e)}"
        )
    
    selfie_encodings = face_recognition.face_encodings(selfie_img)
    
    if not selfie_encodings:
        raise HTTPException(status_code=400, detail="No face detected in the selfie.")
    
    reference_encoding = selfie_encodings[0]
    
    # 2. Start GDrive service and list files
    creds = get_drive_creds()
    service = build('drive', 'v3', credentials=creds)
    all_images = list_drive_images(service, folder_id)
    
    matched_photos = []
    
    # 3. Parallel Processing (5 images at a time, locked C++ compute)
    print(f"Found {len(all_images)} total files in Google Drive. Starting scanning engine...")
    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = {executor.submit(process_image, creds, img, reference_encoding): img for img in all_images}
        
        for future in futures:
            img_data = futures[future]
            result = future.result()
            if result and result.get("match"):
                matched_photos.append(MatchResult(
                    file_id=img_data['id'],
                    file_name=img_data['name'],
                    thumbnail_link=img_data.get('thumbnailLink'),
                    web_view_link=img_data['webViewLink']
                ))
                
    return matched_photos

@app.get("/image/{file_id}")
def serve_image(file_id: str):
    """Proxy endpoint to securely stream Drive images to the frontend, auto-converting HEIC."""
    try:
        creds = get_drive_creds()
        service = build('drive', 'v3', credentials=creds)
        request = service.files().get_media(fileId=file_id)
        fh = io.BytesIO()
        downloader = MediaIoBaseDownload(fh, request)
        done = False
        while not done:
            status, done = downloader.next_chunk()
        
        fh.seek(0)
        img = Image.open(fh)
        
        if img.mode != 'RGB':
            img = img.convert('RGB')
            
        img.thumbnail((600, 600))  # Max sizes for UI gallery
        
        out = io.BytesIO()
        img.save(out, format="JPEG")
        out.seek(0)
        
        return StreamingResponse(out, media_type="image/jpeg")
    except Exception as e:
        print(f"Error serving image {file_id}: {e}")
        raise HTTPException(status_code=404, detail="Image could not be loaded")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
