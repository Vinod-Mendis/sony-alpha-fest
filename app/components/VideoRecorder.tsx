/** @format */

"use client";

import React, { useEffect, useRef, useState } from "react";

const RECORDING_DURATION = 30; // seconds

export default function VideoRecorder() {
  // Permissions & Stream
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  // Mode: 'select' | 'camera' | 'complete'
  const [mode, setMode] = useState<"select" | "camera" | "complete">("select");

  // Camera states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showPointLabel, setShowPointLabel] = useState(false);
  const [progress, setProgress] = useState(0);

  // Video states
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopStream();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (progressIntervalRef.current)
        clearInterval(progressIntervalRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Ensure video plays when stream is available
  useEffect(() => {
    if (mode === "camera" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch((err) => {
        console.error("Video play error:", err);
      });
    }
  }, [mode]);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const requestPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 1280 },
          aspectRatio: { ideal: 0.5625 }, // 9:16 ratio (9/16 = 0.5625)
        },
        audio: true,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Ensure video plays
        videoRef.current.play().catch((err) => {
          console.error("Video play error:", err);
        });
      }

      setHasPermission(true);
      setPermissionDenied(false);
      setMode("camera");
    } catch (error) {
      console.error("Permission denied:", error);
      setPermissionDenied(true);
      setHasPermission(false);
    }
  };

  const playGuideAudio = () => {
    // Placeholder for audio guide
    // In production, you would load actual audio files here
    const audioFiles = [
      "/audio/guide1.mp3",
      "/audio/guide2.mp3",
      "/audio/guide3.mp3",
    ];
    const randomIndex = Math.floor(Math.random() * audioFiles.length);

    audioRef.current = new Audio(audioFiles[randomIndex]);
    audioRef.current.volume = 1.0;
    audioRef.current
      .play()
      .catch((err) => console.log("Audio play failed:", err));
  };

  const stopGuideAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  };

  const startRecording = async () => {
    if (!streamRef.current) return;

    // Start countdown
    setCountdown(3);
    let currentCount = 3;

    countdownTimerRef.current = setInterval(() => {
      currentCount -= 1;

      if (currentCount === 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        beginRecording();
      } else {
        setCountdown(currentCount);
      }
    }, 1000);
  };

  const beginRecording = async () => {
    if (!streamRef.current) return;

    try {
      chunksRef.current = [];

      // Determine supported mime type
      let mimeType = "video/webm;codecs=vp9";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "video/webm;codecs=vp8";
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = "video/webm";
        }
      }

      const options = {
        mimeType,
        videoBitsPerSecond: 2500000,
      };

      const mediaRecorder = new MediaRecorder(streamRef.current, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        setVideoBlob(blob);
        setVideoUrl(url);
        setMode("complete");
        setIsRecording(false);
        setShowPointLabel(false);
        setProgress(0);
        stopGuideAudio();
      };

      mediaRecorder.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      setProgress(0);

      // Play guide audio
      playGuideAudio();

      // Show label after brief delay
      setTimeout(() => {
        setShowPointLabel(true);
      }, 100);

      // Progress animation
      const startTime = Date.now();
      progressIntervalRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTime) / 1000;
        const progressPercent = Math.min(
          (elapsed / RECORDING_DURATION) * 100,
          100
        );
        setProgress(progressPercent);
      }, 50);

      // Recording timer
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const newTime = prev + 1;
          if (newTime >= RECORDING_DURATION) {
            stopRecording();
            return RECORDING_DURATION;
          }
          return newTime;
        });
      }, 1000);
    } catch (error) {
      console.error("Recording error:", error);
      alert("Failed to start recording");
      resetRecording();
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }

    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }

    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }

    stopGuideAudio();
  };

  const resetRecording = () => {
    setIsRecording(false);
    setRecordingTime(0);
    setShowPointLabel(false);
    setProgress(0);
    setCountdown(null);

    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);

    stopGuideAudio();
  };

  const handleBack = () => {
    resetRecording();
    stopStream();
    setMode("select");
    setHasPermission(false);
  };

  const handleRetake = () => {
    setVideoBlob(null);
    setVideoUrl(null);
    setMode("camera");
  };

  const handleUseVideo = () => {
    // Here you would typically send the video to your backend/editor
    console.log("Video ready to use:", videoBlob);
    alert("Video recorded successfully! You can now process it.");

    // For demo purposes, we'll just reset
    handleBack();
  };

  // Circular progress segments
  const renderProgressRing = () => {
    const segments = 40;
    const radius = 60;
    const strokeWidth = 6;
    const center = radius + strokeWidth;
    const circumference = 2 * Math.PI * radius;
    const segmentLength = circumference / segments;
    const gapLength = 4;

    const filledSegments = Math.floor((progress / 100) * segments);

    return (
      <svg
        width={center * 2}
        height={center * 2}
        className="absolute"
        style={{ transform: "rotate(-90deg)" }}>
        {Array.from({ length: segments }).map((_, i) => {
          const angle = (i / segments) * 360;
          const isFilled = i < filledSegments;

          return (
            <circle
              key={i}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={isFilled ? "#fa2c6c" : "rgba(255, 255, 255, 0.2)"}
              strokeWidth={strokeWidth}
              strokeDasharray={`${segmentLength - gapLength} ${
                circumference - (segmentLength - gapLength)
              }`}
              strokeDashoffset={-i * segmentLength}
              className="transition-all duration-100"
            />
          );
        })}
      </svg>
    );
  };

  // SELECT MODE
  if (mode === "select") {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-purple-900 via-pink-800 to-red-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <h1 className="text-white text-4xl md:text-5xl font-bold text-center mb-12 drop-shadow-lg">
            Video Recorder
          </h1>

          <div className="space-y-6">
            <button
              onClick={requestPermissions}
              className="w-full bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white rounded-2xl p-8 shadow-2xl border border-white/20 transition-all duration-300 hover:scale-105 active:scale-95">
              <div className="flex flex-col items-center gap-4">
                <div className="w-20 h-20 md:w-24 md:h-24 bg-white/20 rounded-full flex items-center justify-center">
                  <svg
                    className="w-12 h-12 md:w-14 md:h-14"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <span className="text-2xl md:text-3xl font-semibold">
                  Record Video
                </span>
              </div>
            </button>

            {permissionDenied && (
              <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 text-center">
                <p className="text-white text-sm md:text-base">
                  Camera permission denied. Please allow camera access to record
                  videos.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // CAMERA MODE
  if (mode === "camera") {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="relative w-full max-w-[56.25vh] h-full max-h-[177.78vw] aspect-[9/16]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover mirror"
            style={{ transform: "scaleX(-1)" }}
          />

          {/* Overlay */}
          <div className="absolute inset-0 flex flex-col pointer-events-none">
            {/* Top Bar */}
            <div className="flex justify-between items-center p-4 md:p-6 mt-4 md:mt-6 pointer-events-auto">
              <button
                onClick={handleBack}
                disabled={isRecording || countdown !== null}
                className="bg-white/60 backdrop-blur-sm px-4 py-2 rounded-full text-black font-semibold text-sm md:text-base disabled:opacity-50 hover:bg-white/80 transition-all">
                ← Back
              </button>
            </div>

            {/* Recording Indicator */}
            {isRecording && (
              <div className="flex justify-center -mt-4">
                <div className="bg-[#ff1b63] px-3 py-1.5 md:px-4 md:py-2 rounded-full flex items-center gap-2 animate-pulse">
                  <div className="w-2.5 h-2.5 md:w-3 md:h-3 bg-white rounded-full" />
                  <span className="text-white font-bold text-sm md:text-base">
                    {recordingTime}s / {RECORDING_DURATION}s
                  </span>
                </div>
              </div>
            )}

            {/* Point Label */}
            {showPointLabel && (
              <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-bounce">
                <h2
                  className="text-4xl md:text-6xl lg:text-7xl font-bold text-[#00f2ea] text-center drop-shadow-[0_4px_10px_rgba(255,0,80,1)]"
                  style={{
                    textShadow: "2px 4px 10px #ff0050",
                  }}>
                  Point at the Product
                </h2>
              </div>
            )}

            {/* Countdown Overlay */}
            {countdown !== null && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <div
                  className="text-9xl md:text-[180px] font-bold text-[#00f2ea] drop-shadow-[0_4px_10px_rgba(255,0,80,1)] animate-ping"
                  style={{
                    textShadow: "2px 4px 10px #ff0050",
                    animationDuration: "1s",
                  }}>
                  {countdown}
                </div>
              </div>
            )}

            {/* Camera Controls */}
            <div className="flex-1" />
            <div className="flex justify-center items-center pb-8 md:pb-12 pointer-events-auto">
              <div className="relative flex items-center justify-center">
                {/* Progress Ring */}
                {isRecording && renderProgressRing()}

                {/* Record/Stop Button */}
                {!isRecording && countdown === null ? (
                  <button
                    onClick={startRecording}
                    className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-white/30 border-4 border-[#fa2c6c] flex items-center justify-center hover:scale-110 transition-transform active:scale-95">
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-[#fa2c6c]" />
                  </button>
                ) : isRecording ? (
                  <button
                    onClick={stopRecording}
                    className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-white/30 border-4 border-[#fa2c6c] flex items-center justify-center hover:scale-110 transition-transform active:scale-95">
                    <div className="w-10 h-10 md:w-12 md:h-12 rounded bg-[#fa2c6c]" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // COMPLETE MODE
  if (mode === "complete" && videoUrl) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-purple-900/50 via-pink-800/50 to-red-900/50" />

        <div className="relative z-10 w-full max-w-md mx-4 bg-white/10 backdrop-blur-md rounded-3xl p-6 md:p-8 border border-white/20">
          <h2 className="text-white text-2xl md:text-3xl font-bold text-center mb-6">
            Recording Complete!
          </h2>

          <div className="w-full aspect-[9/16] mb-8">
            <video
              src={videoUrl}
              controls
              className="w-full h-full rounded-2xl shadow-2xl object-cover"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <button
              onClick={handleRetake}
              className="flex-1 bg-white hover:bg-gray-100 text-black font-semibold py-4 md:py-5 px-6 rounded-xl text-lg md:text-xl transition-all hover:scale-105 active:scale-95">
              Retake
            </button>
            <button
              onClick={handleUseVideo}
              className="flex-1 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-semibold py-4 md:py-5 px-6 rounded-xl text-lg md:text-xl transition-all hover:scale-105 active:scale-95">
              Use Video
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
