"use client";

import React, { useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, Search, Download, Trash2, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";

// --- Interfaces ---

interface MatchResult {
  file_id: string;
  file_name: string;
  thumbnail_link?: string;
  web_view_link: string;
}

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
}

interface UploaderProps {
  onFileSelect: (file: File) => void;
  preview: string | null;
  onClear: () => void;
}

interface ScannerUIProps {
  progress: number;
  total: number;
}

interface PhotoGalleryProps {
  photos: MatchResult[];
}

// --- Components ---

const GlassCard: React.FC<GlassCardProps> = ({ children, className = "" }) => (
  <div className={`glass-card p-8 rounded-3xl ${className}`}>
    {children}
  </div>
);

const Uploader: React.FC<UploaderProps> = ({ onFileSelect, preview, onClear }) => {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (files) => onFileSelect(files[0]),
    accept: { "image/*": [] },
    multiple: false,
  });

  return (
    <div className="w-full max-w-xl mx-auto space-y-6">
      {!preview ? (
        <div 
          {...getRootProps()} 
          className={`border-2 border-dashed rounded-3xl p-12 text-center cursor-pointer transition-all duration-300
            ${isDragActive ? "border-[#5B3FE8] bg-[rgba(91,63,232,0.1)]" : "border-white/20 hover:border-white/40"}`}
        >
          <input {...getInputProps()} />
          <div className="flex flex-col items-center gap-4">
            <div className="p-4 bg-white/5 rounded-2xl">
              <Upload className="w-8 h-8 text-[#5B3FE8]" />
            </div>
            <h3 className="text-xl font-semibold">Drop your Selfie</h3>
            <p className="text-white/40 max-w-xs">Match your face against a shared Google Drive folder in seconds.</p>
          </div>
        </div>
      ) : (
        <GlassCard className="relative overflow-hidden group">
          <img src={preview} alt="Selfie" className="w-full aspect-square object-cover rounded-2xl mb-4" />
          <button 
            onClick={(e) => { e.stopPropagation(); onClear(); }}
            className="absolute top-4 right-4 p-2 bg-black/50 backdrop-blur-md rounded-full text-white/60 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h4 className="font-medium">Selfie Ready</h4>
            <p className="text-sm text-white/40">The Anti-Gravity engine is locked on.</p>
          </div>
        </GlassCard>
      )}
    </div>
  );
};

const ScannerUI: React.FC<ScannerUIProps> = ({ progress, total }) => (
  <div className="flex flex-col items-center gap-8 py-20">
    <div className="relative">
      <div className="absolute inset-0 bg-[#5B3FE8] opacity-20 blur-3xl rounded-full" />
      <div className="relative w-32 h-32 border-4 border-t-[#5B3FE8] border-r-[#5B3FE8] border-b-white/10 border-l-white/10 rounded-full animate-spin" />
    </div>
    <div className="text-center space-y-2">
      <h2 className="text-4xl font-bold tracking-tight">Scanning Drive</h2>
      <p className="text-xl text-white/40">Searching {total ? `${progress} of ${total}` : 'folders'}... Hold tight.</p>
    </div>
  </div>
);

const PhotoGallery: React.FC<PhotoGalleryProps> = ({ photos }) => {
  const downloadAll = async () => {
    for (const photo of photos) {
      try {
        const response = await fetch(`http://localhost:8000/image/${photo.file_id}`);
        if (!response.ok) throw new Error("Failed to fetch image");
        
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        
        // Preserve original filename extension if possible, else default to .jpg
        const extMatch = photo.file_name.match(/\.([0-9a-z]+)(?:[\?#]|$)/i);
        const saveName = extMatch ? photo.file_name : `${photo.file_name}.jpg`;
        a.download = saveName;
        
        document.body.appendChild(a);
        a.click();
        
        window.URL.revokeObjectURL(url);
        
        // Small stagger to prevent browser lockup during batch saves
        await new Promise(resolve => setTimeout(resolve, 300));
      } catch (err) {
        console.error("Failed to download", photo.file_name, err);
      }
    }
  };

  if (photos.length === 0) {
    return (
      <div className="space-y-12 pb-24 text-center">
        <div className="p-12 glass rounded-3xl max-w-2xl mx-auto space-y-4">
          <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Search className="w-8 h-8 text-white/40" />
          </div>
          <h2 className="text-3xl font-bold">No Matches Found</h2>
          <p className="text-white/40 text-lg">
            The engine scoured the entire Drive folder, but could not detect your face in any of the photos. Try another folder or a clearer selfie!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 px-4">
        <div>
          <h2 className="text-4xl font-bold mb-2">Results Found</h2>
          <p className="text-white/40">{photos.length} matches discovered in the drive.</p>
        </div>
        <button 
          onClick={downloadAll}
          className="px-8 py-4 bg-[#5B3FE8] hover:bg-[#4A32D1] transition-all rounded-2xl font-bold flex items-center gap-3 accent-glow"
        >
          <Download className="w-6 h-6" />
          Download All
        </button>
      </div>
      
      <div className="masonry-grid px-4">
        {photos.map((photo, i) => (
          <motion.div 
            key={photo.file_id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="masonry-item rounded-2xl overflow-hidden glass hover:border-white/20 transition-all group"
          >
            <div className="relative aspect-[3/4] w-full bg-white/5 flex items-center justify-center">
              <img 
                src={`http://localhost:8000/image/${photo.file_id}`} 
                alt={photo.file_name} 
                className="absolute inset-0 w-full h-full object-cover" 
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <span className="text-xs text-white/40 truncate max-w-[150px]">{photo.file_name}</span>
              <a href={photo.web_view_link} target="_blank" rel="noopener noreferrer" className="p-2 hover:bg-white/10 rounded-lg transition-all">
                <Search className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

// --- Main Page ---

export default function Home() {
  const [folderId, setFolderId] = useState("");
  const [selfie, setSelfie] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (file: File) => {
    setSelfie(file);
    setPreview(URL.createObjectURL(file));
  };

  const startScan = async () => {
    if (!folderId) {
      setError("Please provide a Google Drive Folder ID.");
      return;
    }
    if (!selfie) {
      setError("Please upload a selfie to start matching.");
      return;
    }

    setScanning(true);
    setError(null);
    setResults(null);

    const formData = new FormData();
    formData.append("selfie", selfie);
    
    try {
      const response = await axios.post(`http://localhost:8000/scan?folder_id=${folderId}`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResults(response.data);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Something went wrong during the scan. Ensure the backend is running.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <main className="min-h-screen relative">
      {/* Background Orbs */}
      <div className="fixed top-[-20%] left-[-10%] w-[50%] h-[50%] bg-[#5B3FE8]/20 blur-[150px] rounded-full pointer-events-none" />
      <div className="fixed bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-[#4A32D1]/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-7xl mx-auto px-6 pt-12">
        {/* Nav */}
        <nav className="flex items-center justify-between mb-24">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-[#5B3FE8] rounded-xl flex items-center justify-center">
              <Search className="text-white w-6 h-6" />
            </div>
            <span className="text-2xl font-black tracking-tighter uppercase">FindMe.ai</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-neutral-400">
            <span className="hover:text-white cursor-pointer transition-colors">How it works</span>
            <span className="hover:text-white cursor-pointer transition-colors">Security</span>
            <span className="p-3 bg-white/5 rounded-xl text-white">Drive Linked</span>
          </div>
        </nav>

        <AnimatePresence mode="wait">
          {!scanning && !results ? (
            <motion.div 
              key="hero"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center gap-12"
            >
              <div className="text-center space-y-4">
                <h1 className="text-6xl md:text-8xl font-black tracking-tight leading-none text-gradient mb-6">
                  Anti-Gravity <br /> Searching.
                </h1>
                <p className="text-xl text-white/40 max-w-2xl mx-auto leading-relaxed">
                  Defy the weight of manual photo searching. Drop a selfie and let the engine find you in thousands of drive photos instantly.
                </p>
              </div>

              <div className="w-full max-w-md space-y-4">
                 <input 
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    placeholder="Enter Folder ID (e.g. 1a2b3c...)"
                    className="w-full px-6 py-4 bg-white/5 border border-white/10 rounded-2xl outline-none focus:border-[#5B3FE8] transition-all"
                 />
                 <Uploader 
                    onFileSelect={handleFileSelect} 
                    preview={preview} 
                    onClear={() => { setSelfie(null); setPreview(null); }}
                  />
                  {error && (
                    <div className="text-red-400 text-sm text-center bg-red-400/10 p-4 rounded-xl border border-red-400/20">
                      {error}
                    </div>
                  )}
                  <button 
                    onClick={startScan}
                    className="w-full py-5 bg-[#5B3FE8] hover:bg-[#4A32D1] transition-all rounded-2xl font-bold flex items-center justify-center gap-3 text-xl accent-glow"
                  >
                    Start Matching Engine
                  </button>
              </div>
            </motion.div>
          ) : scanning ? (
            <motion.div 
              key="scanning"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
               <ScannerUI progress={0} total={0} />
            </motion.div>
          ) : results ? (
            <motion.div 
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <PhotoGallery photos={results} />
              <div className="flex justify-center mt-12 pb-24">
                <button 
                  onClick={() => { setResults(null); setSelfie(null); setPreview(null); }}
                  className="px-8 py-3 glass hover:bg-white/10 transition-all rounded-xl font-medium"
                >
                  Start New Search
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <footer className="py-12 text-center text-white/20 text-xs border-t border-white/5 mx-24">
        &copy; 2026 FindMe.ai - Built on the Anti-Gravity Engine. Powered by Google Drive & Dlib.
      </footer>
    </main>
  );
}
