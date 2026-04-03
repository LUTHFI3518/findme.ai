# 🚀 FindMe.ai - The "Anti-Gravity" Photo Engine

Eliminate the weight of manual photo searching in massive Google Drive repositories. FindMe.ai uses facial recognition to match your selfie against thousands of files instantly.

## 🏗️ Architecture

- **Backend**: Python (FastAPI + `face_recognition` + Google Drive API v3)
- **Frontend**: Next.js 14+ (Tailwind CSS + Framer Motion + Lucide Icons)
- **Core Engine**: Euclidean Distance Matching (dlib-based)

---

## 🛠️ Authentication Paths

You can connect to Google Drive in two ways:

### Path A: Service Account (Server-to-Server)
Best for automated systems or shared servers.
1. Enable **Google Drive API** in Google Cloud Console.
2. Create a **Service Account** and download the `service_account.json`.
3. Place it in `backend/service_account.json`.
4. **Share** your Drive folder with the Service Account email.

### Path B: OAuth2 (User Login)
Best for personal use. The script will pop up a "Login with Google" window.
1. Enable **Google Drive API** in Google Cloud Console.
2. Create **OAuth 2.0 Client IDs** (Type: Desktop App).
3. Download the JSON and rename it to `backend/credentials.json`.
4. When you run the scan, a browser window will open for you to log in.

---

## 🚀 Getting Started

### 1. Backend Setup
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
# Build dependencies (requires cmake)
pip install -r requirements.txt
python main.py
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

---

## 🧬 How to Search
1. Locate your **Folder_ID** (from the Drive URL: `drive.google.com/drive/folders/FOLDER_ID`).
2. Paste the **Folder_ID** into the FindMe.ai UI at `localhost:3000`.
3. Drop your **Selfie**.
4. Launch the **Anti-Gravity Matching Engine**.

---

## 🔒 Security
FindMe.ai processes photos in memory and does not store them. Facial embeddings are generated on-the-fly and discarded after matching.
