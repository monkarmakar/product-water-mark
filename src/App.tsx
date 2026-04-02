/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect, useCallback, ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Upload, 
  Download, 
  Settings, 
  Image as ImageIcon, 
  X, 
  Type, 
  Maximize, 
  Palette, 
  LayoutGrid,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';

type Position = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
type WatermarkMode = 'single' | 'repeat-line' | 'grid';

interface WatermarkSettings {
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
  position: Position;
  margin: number;
  mode: WatermarkMode;
  rotation: number;
  spacing: number;
}

interface ProcessedImage {
  id: string;
  originalName: string;
  originalUrl: string;
  watermarkedUrl: string;
  status: 'processing' | 'completed' | 'error';
}

export default function App() {
  const [images, setImages] = useState<ProcessedImage[]>([]);
  const [settings, setSettings] = useState<WatermarkSettings>({
    text: 'Your Watermark',
    fontSize: 48,
    color: '#ffffff',
    opacity: 0.5,
    position: 'bottom-right',
    margin: 40,
    mode: 'single',
    rotation: 0,
    spacing: 100,
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processImage = useCallback(async (file: File, watermarkSettings: WatermarkSettings): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }

        canvas.width = img.width;
        canvas.height = img.height;

        // Draw original image
        ctx.drawImage(img, 0, 0);

        // Configure watermark
        const fontSize = (img.width / 1000) * watermarkSettings.fontSize;
        ctx.font = `${fontSize}px sans-serif`;
        ctx.fillStyle = watermarkSettings.color;
        ctx.globalAlpha = watermarkSettings.opacity;
        ctx.textBaseline = 'middle';

        const textMetrics = ctx.measureText(watermarkSettings.text);
        const textWidth = textMetrics.width;
        const textHeight = fontSize;
        const spacing = (img.width / 1000) * watermarkSettings.spacing;

        if (watermarkSettings.mode === 'single') {
          let x = 0;
          let y = 0;
          const margin = (img.width / 1000) * watermarkSettings.margin;

          switch (watermarkSettings.position) {
            case 'top-left':
              x = margin;
              y = margin + textHeight / 2;
              break;
            case 'top-right':
              x = canvas.width - textWidth - margin;
              y = margin + textHeight / 2;
              break;
            case 'bottom-left':
              x = margin;
              y = canvas.height - margin - textHeight / 2;
              break;
            case 'bottom-right':
              x = canvas.width - textWidth - margin;
              y = canvas.height - margin - textHeight / 2;
              break;
            case 'center':
              x = (canvas.width - textWidth) / 2;
              y = canvas.height / 2;
              break;
          }

          ctx.save();
          ctx.translate(x + textWidth / 2, y);
          ctx.rotate((watermarkSettings.rotation * Math.PI) / 180);
          ctx.fillText(watermarkSettings.text, -textWidth / 2, 0);
          ctx.restore();
        } else if (watermarkSettings.mode === 'repeat-line') {
          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((watermarkSettings.rotation * Math.PI) / 180);
          
          const totalWidth = Math.sqrt(canvas.width ** 2 + canvas.height ** 2) * 1.5;
          const step = textWidth + spacing;
          
          for (let x = -totalWidth / 2; x < totalWidth / 2; x += step) {
            ctx.fillText(watermarkSettings.text, x, 0);
          }
          ctx.restore();
        } else if (watermarkSettings.mode === 'grid') {
          ctx.save();
          const stepX = textWidth + spacing;
          const stepY = textHeight + spacing;
          
          ctx.rotate((watermarkSettings.rotation * Math.PI) / 180);
          
          // Expand grid to cover rotated area
          const diag = Math.sqrt(canvas.width ** 2 + canvas.height ** 2) * 1.5;
          
          for (let y = -diag; y < diag; y += stepY) {
            for (let x = -diag; x < diag; x += stepX) {
              ctx.fillText(watermarkSettings.text, x, y);
            }
          }
          ctx.restore();
        }

        canvas.toBlob((blob) => {
          if (blob) {
            resolve(URL.createObjectURL(blob));
          } else {
            reject(new Error('Canvas toBlob failed'));
          }
        }, 'image/jpeg', 0.9);
      };
      img.onerror = () => reject(new Error('Image load failed'));
    });
  }, []);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;

    setIsProcessing(true);
    const newImages: ProcessedImage[] = files.map((file: File) => ({
      id: Math.random().toString(36).substr(2, 9),
      originalName: file.name,
      originalUrl: URL.createObjectURL(file),
      watermarkedUrl: '',
      status: 'processing',
    }));

    setImages(prev => [...prev, ...newImages]);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const watermarkedUrl = await processImage(file, settings);
        setImages(prev => prev.map(img => 
          img.originalName === file.name && img.status === 'processing'
            ? { ...img, watermarkedUrl, status: 'completed' }
            : img
        ));
      } catch (error) {
        console.error('Error processing image:', error);
        setImages(prev => prev.map(img => 
          img.originalName === file.name && img.status === 'processing'
            ? { ...img, status: 'error' }
            : img
        ));
      }
    }
    setIsProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeImage = (id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
  };

  const downloadImage = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `watermarked_${filename}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const clearAll = () => {
    setImages([]);
  };

  const downloadAll = async () => {
    setIsDownloadingAll(true);
    for (const img of images) {
      if (img.status === 'completed') {
        downloadImage(img.watermarkedUrl, img.originalName);
        // Small delay to prevent browser from blocking multiple downloads
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
    setIsDownloadingAll(false);
  };

  // Re-process images when settings change
  useEffect(() => {
    const reprocessImages = async () => {
      if (images.length === 0) return;
      
      // Only re-process if not already processing from an upload
      if (isProcessing) return;

      const updatedImages = await Promise.all(images.map(async (img) => {
        try {
          // We need the original file to re-process. 
          // Since we don't store the File object in state (to avoid serialization issues),
          // we'll fetch the original blob from the originalUrl.
          const response = await fetch(img.originalUrl);
          const blob = await response.blob();
          const file = new File([blob], img.originalName, { type: blob.type });
          
          const watermarkedUrl = await processImage(file, settings);
          return { ...img, watermarkedUrl, status: 'completed' as const };
        } catch (error) {
          console.error('Error re-processing image:', error);
          return { ...img, status: 'error' as const };
        }
      }));

      setImages(updatedImages);
    };

    const timeoutId = setTimeout(reprocessImages, 500); // Debounce
    return () => clearTimeout(timeoutId);
  }, [settings, processImage]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <ImageIcon className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Watermark Pro</h1>
          </div>
          <div className="flex items-center gap-4">
            {images.length > 0 && (
              <div className="flex items-center gap-3">
                <button 
                  onClick={clearAll}
                  className="text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors"
                >
                  Clear All
                </button>
                <button 
                  onClick={downloadAll}
                  disabled={isDownloadingAll || images.every(i => i.status !== 'completed')}
                  className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all shadow-sm active:scale-95"
                >
                  {isDownloadingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Download All
                </button>
              </div>
            )}
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all shadow-sm active:scale-95"
            >
              <Upload className="w-4 h-4" />
              Upload Images
            </button>
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleFileUpload}
              multiple 
              accept="image/*" 
              className="hidden" 
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar Controls */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <Settings className="w-5 h-5 text-blue-600" />
              <h2 className="font-semibold">Watermark Settings</h2>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <Type className="w-4 h-4" /> Watermark Text
                </label>
                <input 
                  type="text" 
                  value={settings.text}
                  onChange={(e) => setSettings({ ...settings, text: e.target.value })}
                  placeholder="Enter text..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                    <Maximize className="w-4 h-4" /> Size
                  </label>
                  <input 
                    type="number" 
                    value={settings.fontSize}
                    onChange={(e) => setSettings({ ...settings, fontSize: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                    <Palette className="w-4 h-4" /> Color
                  </label>
                  <div className="flex gap-2">
                    <input 
                      type="color" 
                      value={settings.color}
                      onChange={(e) => setSettings({ ...settings, color: e.target.value })}
                      className="w-10 h-10 p-1 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                    />
                    <input 
                      type="text" 
                      value={settings.color}
                      onChange={(e) => setSettings({ ...settings, color: e.target.value })}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-medium text-slate-700">Opacity</label>
                  <span className="text-xs font-mono text-slate-500">{Math.round(settings.opacity * 100)}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.1"
                  value={settings.opacity}
                  onChange={(e) => setSettings({ ...settings, opacity: Number(e.target.value) })}
                  className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-medium text-slate-700">Margin</label>
                  <span className="text-xs font-mono text-slate-500">{settings.margin}px</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="200" 
                  step="5"
                  value={settings.margin}
                  onChange={(e) => setSettings({ ...settings, margin: Number(e.target.value) })}
                  className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4" /> Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['single', 'repeat-line', 'grid'] as WatermarkMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setSettings({ ...settings, mode: m })}
                      className={`px-2 py-2 rounded-lg text-[10px] font-medium uppercase tracking-wider border transition-all ${
                        settings.mode === m 
                          ? 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm' 
                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      {m.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-slate-700">Rotation</label>
                    <span className="text-xs font-mono text-slate-500">{settings.rotation}°</span>
                  </div>
                  <input 
                    type="range" 
                    min="-180" 
                    max="180" 
                    step="1"
                    value={settings.rotation}
                    onChange={(e) => setSettings({ ...settings, rotation: Number(e.target.value) })}
                    className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-slate-700">Spacing</label>
                    <span className="text-xs font-mono text-slate-500">{settings.spacing}px</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="500" 
                    step="10"
                    value={settings.spacing}
                    onChange={(e) => setSettings({ ...settings, spacing: Number(e.target.value) })}
                    className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>
              </div>

              {settings.mode === 'single' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4" /> Position
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'] as Position[]).map((pos) => (
                      <button
                        key={pos}
                        onClick={() => setSettings({ ...settings, position: pos })}
                        className={`px-2 py-2 rounded-lg text-[10px] font-medium uppercase tracking-wider border transition-all ${
                          settings.position === pos 
                            ? 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm' 
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {pos.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
            <p className="text-xs text-blue-700 leading-relaxed">
              <strong>Tip:</strong> You can upload multiple images at once. Watermarks are applied automatically based on your current settings.
            </p>
          </div>
        </aside>

        {/* Main Content Area */}
        <section className="lg:col-span-8">
          {images.length === 0 ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="h-[60vh] border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center gap-4 bg-white hover:bg-slate-50 hover:border-blue-300 transition-all cursor-pointer group"
            >
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                <Upload className="w-8 h-8 text-slate-400 group-hover:text-blue-500" />
              </div>
              <div className="text-center">
                <h3 className="text-lg font-semibold text-slate-900">Drop your products here</h3>
                <p className="text-slate-500 text-sm">Support JPG, PNG, WEBP up to 10MB</p>
              </div>
              <button className="mt-2 px-6 py-2 bg-white border border-slate-200 rounded-full text-sm font-medium shadow-sm group-hover:shadow-md transition-all">
                Select Files
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <AnimatePresence mode="popLayout">
                {images.map((img) => (
                  <motion.div
                    key={img.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow group"
                  >
                    <div className="relative aspect-square bg-slate-100 flex items-center justify-center">
                      {img.status === 'processing' ? (
                        <div className="flex flex-col items-center gap-2">
                          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                          <span className="text-xs font-medium text-slate-500">Processing...</span>
                        </div>
                      ) : img.status === 'completed' ? (
                        <img 
                          src={img.watermarkedUrl} 
                          alt={img.originalName}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-red-500">
                          <AlertCircle className="w-8 h-8" />
                          <span className="text-xs font-medium">Failed to process</span>
                        </div>
                      )}
                      
                      <button 
                        onClick={() => removeImage(img.id)}
                        className="absolute top-3 right-3 p-1.5 bg-white/80 backdrop-blur-sm rounded-full text-slate-600 hover:text-red-600 hover:bg-white shadow-sm transition-all opacity-0 group-hover:opacity-100"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      {img.status === 'completed' && (
                        <div className="absolute bottom-3 right-3">
                          <CheckCircle2 className="w-5 h-5 text-green-500 drop-shadow-sm" />
                        </div>
                      )}
                    </div>
                    
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{img.originalName}</p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                          {img.status}
                        </p>
                      </div>
                      {img.status === 'completed' && (
                        <button 
                          onClick={() => downloadImage(img.watermarkedUrl, img.originalName)}
                          className="p-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm active:scale-95"
                          title="Download"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>
      </main>

      {/* Footer / Status Bar */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 py-3 px-4 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span>{images.length} Images</span>
            <span>{images.filter(i => i.status === 'completed').length} Processed</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 bg-green-500 rounded-full"></span>
            System Ready
          </div>
        </div>
      </footer>
    </div>
  );
}
