import React, { useRef, useState, useCallback } from 'react';
import { Camera, Upload, X } from 'lucide-react';

interface CameraCaptureProps {
  onImageCapture: (imageData: string) => void;
  onMultipleImagesCapture: (imageData: string[]) => void;
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({ onImageCapture, onMultipleImagesCapture }) => {
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const checkCameraSupport = (): boolean => {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  };

  const checkCameraPermissions = async (): Promise<boolean> => {
    try {
      const result = await navigator.permissions.query({ name: 'camera' as PermissionName });
      return result.state === 'granted';
    } catch (error) {
      // Permissions API not supported, assume we can try
      return true;
    }
  };

  const startCamera = useCallback(async () => {
    // Check if camera is supported
    if (!checkCameraSupport()) {
      alert('Camera not supported on this device. Please use the Upload Image option.');
      return;
    }

    // Check permissions first
    const hasPermission = await checkCameraPermissions();
    
    if (!hasPermission) {
      alert('Camera permission not granted. Please:\n1. Look for a permission popup\n2. Click "Allow" when prompted\n3. If you see "Blocked", click the lock/info icon in address bar and change to "Allow"\n4. Refresh the page');
      return;
    }

    try {
      // Try different camera configurations for mobile
      let stream;
      try {
        // Try rear camera first
        stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      } catch (rearError) {
        // Fallback to front camera
        stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            facingMode: 'user',
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      }
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setIsCameraActive(true);
      }
    } catch (error: any) {
      console.error('Error accessing camera:', error);
      
      if (error.name === 'NotAllowedError') {
        alert('Camera permission denied. Please:\n1. Click the lock/info icon in your browser address bar\n2. Set Camera permission to "Allow"\n3. Refresh the page and try again');
      } else if (error.name === 'NotFoundError') {
        alert('No camera found. Please use the Upload Image option instead.');
      } else if (error.name === 'NotReadableError') {
        alert('Camera is already in use by another app. Please close other apps and try again.');
      } else if (error.name === 'OverconstrainedError') {
        alert('Camera constraints not supported. Please use the Upload Image option.');
      } else {
        alert('Camera access failed. Please use the Upload Image option or try a different browser.');
      }
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  const capturePhoto = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      if (context) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0);
        
        const imageData = canvas.toDataURL('image/jpeg');
        setCapturedImage(imageData);
        onImageCapture(imageData);
        stopCamera();
      }
    }
  }, [onImageCapture, stopCamera]);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const readers: Promise<string>[] = [];
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const reader = new FileReader();
        
        const promise = new Promise<string>((resolve) => {
          reader.onload = (e) => {
            const imageData = e.target?.result as string;
            resolve(imageData);
          };
        });
        
        readers.push(promise);
        reader.readAsDataURL(file);
      }
      
      Promise.all(readers).then((imageDataArray) => {
        if (imageDataArray.length === 1) {
          // Single image - use existing flow
          setCapturedImage(imageDataArray[0]);
          onImageCapture(imageDataArray[0]);
        } else {
          // Multiple images - use new flow
          onMultipleImagesCapture(imageDataArray);
        }
      });
    }
  }, [onImageCapture, onMultipleImagesCapture]);

  const retakePhoto = useCallback(() => {
    setCapturedImage(null);
    startCamera();
  }, [startCamera]);

  const clearImage = useCallback(() => {
    setCapturedImage(null);
    stopCamera();
  }, [stopCamera]);

  return (
    <div className="w-full max-w-md mx-auto p-4">
      {!capturedImage ? (
        <div className="space-y-4">
          {!isCameraActive ? (
            <div className="space-y-4">
              <button
                onClick={startCamera}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Camera size={20} />
                Open Camera
              </button>
              
              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <button className="w-full flex items-center justify-center gap-2 bg-gray-600 text-white px-6 py-3 rounded-lg hover:bg-gray-700 transition-colors">
                  <Upload size={20} />
                  Upload Images (Multiple)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative bg-black rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full h-auto"
                />
                <canvas ref={canvasRef} className="hidden" />
              </div>
              
              <div className="flex gap-4">
                <button
                  onClick={capturePhoto}
                  className="flex-1 bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition-colors"
                >
                  Capture
                </button>
                <button
                  onClick={stopCamera}
                  className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg hover:bg-red-700 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <img
              src={capturedImage}
              alt="Captured"
              className="w-full h-auto rounded-lg"
            />
            <button
              onClick={clearImage}
              className="absolute top-2 right-2 bg-red-600 text-white p-2 rounded-full hover:bg-red-700 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
          
          <div className="flex gap-4">
            <button
              onClick={retakePhoto}
              className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Retake
            </button>
            <button
              onClick={clearImage}
              className="flex-1 bg-gray-600 text-white px-6 py-3 rounded-lg hover:bg-gray-700 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
