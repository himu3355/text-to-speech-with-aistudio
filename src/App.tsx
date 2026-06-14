import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Volume2, 
  Database, 
  Terminal, 
  AudioLines, 
  Sparkles, 
  Download, 
  RefreshCw, 
  Trash2, 
  Plus, 
  FileAudio, 
  FileDown, 
  UploadCloud,
  Search,
  CheckCircle2,
  AlertTriangle,
  Play,
  Square,
  BadgeAlert,
  Loader2,
  Info
} from "lucide-react";
import { PREBUILT_VOICES, SPEAKING_TONES, TestRecord, OperationLog } from "./types";
import { playPcmBase64, pcmToWavBlob, downloadWavFile, downloadMp3File } from "./utils";

// Seed active test records matching the user narration context
const INITIAL_RECORDS: TestRecord[] = [
  {
    id: "rec-1",
    title: "Restore Feature Checklist",
    content: "Verify the restore function. First, I will create a test record. Now I will create a backup successfully. Let's verify the backup. Next, I will delete the test record. And now, let's restore the backup. Boom! It's done, the record is back.",
    createdAt: new Date(Date.now() - 3600000 * 2).toLocaleString(),
    voice: "Kore",
    tone: "cheerful"
  },
  {
    id: "rec-2",
    title: "USB Debugging Checklist",
    content: "Before we continue, make sure USB Debugging is enabled on your Android device. Once that is done, you can install the application directly on your phone and run it smoothly.",
    createdAt: new Date(Date.now() - 3600000).toLocaleString(),
    voice: "Fenrir",
    tone: "serious"
  },
  {
    id: "rec-3",
    title: "System Greeting Intro",
    content: "Welcome to the Speech Synthesizer and Backup Log Manager! This server converts any text record into vocal speech in real time with Gemini 3.1.",
    createdAt: new Date().toLocaleString(),
    voice: "Zephyr",
    tone: "calm"
  }
];

export default function App() {
  const [records, setRecords] = useState<TestRecord[]>(() => {
    const saved = localStorage.getItem("tts_records");
    return saved ? JSON.parse(saved) : INITIAL_RECORDS;
  });

  const [logs, setLogs] = useState<OperationLog[]>(() => {
    const saved = localStorage.getItem("tts_logs");
    if (saved) return JSON.parse(saved);
    return [
      {
        id: "log-1",
        timestamp: new Date(Date.now() - 5000).toLocaleTimeString(),
        type: "info",
        message: "Speech Synthesizer application successfully initialized."
      },
      {
        id: "log-2",
        timestamp: new Date(Date.now() - 4000).toLocaleTimeString(),
        type: "success",
        message: "USB Debugging state matches active environment. Development build online."
      },
      {
        id: "log-3",
        timestamp: new Date().toLocaleTimeString(),
        type: "info",
        message: `Database loaded. Active records: ${INITIAL_RECORDS.length}`
      }
    ];
  });

  // Client states
  const [searchQuery, setSearchQuery] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newVoice, setNewVoice] = useState<TestRecord["voice"]>("Kore");
  const [newTone, setNewTone] = useState<TestRecord["tone"]>("cheerful");
  const [isGeneratingId, setIsGeneratingId] = useState<string | null>(null);
  const [activePlaybackId, setActivePlaybackId] = useState<string | null>(null);
  const [isAddingFormOpen, setIsAddingFormOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeLogTab, setActiveLogTab] = useState<"all" | "system" | "audio" | "database">("all");

  // Local Web Reader & Selection states
  const [speechRate, setSpeechRate] = useState(1.0);
  const [speechPitch, setSpeechPitch] = useState(1.0);
  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [availableLocalVoices, setAvailableLocalVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [localSynthesisVoice, setLocalSynthesisVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [isGeneratingCustomText, setIsGeneratingCustomText] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const audioPlaybackRef = useRef<{ stop: () => void } | null>(null);

  // Sync state modifications to local storage
  useEffect(() => {
    localStorage.setItem("tts_records", JSON.stringify(records));
  }, [records]);

  useEffect(() => {
    localStorage.setItem("tts_logs", JSON.stringify(logs));
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Stop running audio streams when component unmounts
  useEffect(() => {
    return () => {
      if (audioPlaybackRef.current) {
        audioPlaybackRef.current.stop();
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Populates local browser TTS voices
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        setAvailableLocalVoices(voices);
        // Default to English language voice if available
        const englishVoice = voices.find(v => v.lang.startsWith("en") && !v.name.includes("Google")) 
          || voices.find(v => v.lang.startsWith("en")) 
          || voices[0];
        setLocalSynthesisVoice(englishVoice || null);
      };
      
      loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    }
  }, []);

  // Track page selections for instant context reader
  useEffect(() => {
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      const text = selection ? selection.toString().trim() : "";
      if (text && text.length > 1 && text.length < 1500) {
        setSelectedText(text);
      }
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, []);

  // Log dispatch function
  const addLog = (type: OperationLog["type"], message: string) => {
    const newLog: OperationLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toLocaleTimeString(),
      type,
      message
    };
    setLogs((prev) => [...prev, newLog]);
  };

  // Convert Record to Speech
  const generateSpeech = async (record: TestRecord) => {
    if (!record.content.trim()) {
      addLog("error", "Cannot convert empty content to speech.");
      return;
    }

    setIsGeneratingId(record.id);
    addLog("info", `Requesting speech synthesis for record "${record.title}" using voice ${record.voice} (${record.tone})...`);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: record.content,
          voice: record.voice,
          tone: record.tone,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Speech generation failed on server.");
      }

      // Update record with speech cache
      setRecords((prev) =>
        prev.map((r) => r.id === record.id ? { ...r, audioBase64: data.audio } : r)
      );

      addLog("success", `Vocal speech synthesis complete for: "${record.title}". (${(data.audio.length / 1024).toFixed(1)} KB PCM buffered)`);
      // Auto play right away!
      playBufferedAudio(record.id, data.audio);
    } catch (error: any) {
      console.error(error);
      const msg = error.message || "Could not synthesize speech.";
      setErrorMessage(msg);
      addLog("error", `Synthesis failed: ${msg}`);
    } finally {
      setIsGeneratingId(null);
    }
  };

  // Play buffered audio
  const playBufferedAudio = (recordId: string, base64: string) => {
    // If playing any audio right now, stop it
    if (audioPlaybackRef.current) {
      audioPlaybackRef.current.stop();
      audioPlaybackRef.current = null;
    }

    if (activePlaybackId === recordId) {
      setActivePlaybackId(null);
      addLog("info", "Audio playback stopped by user.");
      return;
    }

    setActivePlaybackId(recordId);
    const result = playPcmBase64(base64, 24000, () => {
      setActivePlaybackId(null);
      addLog("info", "Audio playback finished.");
    });

    if (result) {
      audioPlaybackRef.current = result;
      addLog("audio", `Playing cached audio buffer for record ID: ${recordId}`);
    } else {
      setActivePlaybackId(null);
      addLog("error", "Failed to initialize Web Audio device context.");
    }
  };

  // Local browser reader / selection voice controllers
  const stopLocalSpeech = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsPlayingLocal(false);
      addLog("info", "Local speech transcription reader interrupted.");
    }
  };

  const speakLocalSpeech = (textToSpeak: string) => {
    if (!textToSpeak.trim()) {
      addLog("warn", "Cannot read empty selection text.");
      return;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      // Cancel previous voices
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      if (localSynthesisVoice) {
        utterance.voice = localSynthesisVoice;
      }
      utterance.rate = speechRate;
      utterance.pitch = speechPitch;
      
      utterance.onstart = () => {
        setIsPlayingLocal(true);
        addLog("audio", `Reading text using voice "${localSynthesisVoice?.name || "Standard Default"}". Speed: ${speechRate}x, Pitch: ${speechPitch}`);
      };
      
      utterance.onend = () => {
        setIsPlayingLocal(false);
        addLog("success", "Speech read-aloud completed successfully.");
      };
      
      utterance.onerror = (e) => {
        setIsPlayingLocal(false);
        addLog("error", `Local TTS playback error: ${e.error || "Unknown error"}`);
      };
      
      window.speechSynthesis.speak(utterance);
    } else {
      addLog("error", "Your browser does not support Speech Synthesis API.");
    }
  };

  const speakEntireContent = () => {
    if (records.length === 0) {
      addLog("warn", "No active script records to read aloud.");
      return;
    }
    const concatenatedText = records.map((r, idx) => `Script Record ${idx + 1}, ${r.title}: ${r.content}`).join(". ");
    speakLocalSpeech(concatenatedText);
  };

  const handleCustomSelectionGeminiTTS = async (customText: string, specificTitle = "Custom Text Synthesis") => {
    if (!customText.trim()) return;
    setIsGeneratingCustomText(true);
    addLog("info", `Requesting high-fidelity server TTS cache for selection (${customText.substring(0, 40)}...)...`);
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: customText,
          voice: newVoice,
          tone: newTone
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed synthesis.");
      }
      addLog("success", `Custom high-fidelity transcription cached with Gemini TTS model!`);

      // Add to database so it features in active record boards with dual downloads (.WAV & .MP3)
      const newRec: TestRecord = {
        id: `rec-custom-${Date.now()}`,
        title: specificTitle,
        content: customText,
        createdAt: new Date().toLocaleString(),
        voice: newVoice,
        tone: newTone,
        audioBase64: data.audio
      };
      setRecords((prev) => [newRec, ...prev]);
      
      // Auto-play the returned audio!
      playBufferedAudio(newRec.id, data.audio);
    } catch (err: any) {
      addLog("error", `High-fidelity custom synthesis failed: ${err.message || err}`);
    } finally {
      setIsGeneratingCustomText(false);
    }
  };

  // Create a brand new record
  const handleAddNewRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      addLog("warn", "Cannot create record with blank title or blank body.");
      return;
    }

    const newRec: TestRecord = {
      id: `rec-${Date.now()}`,
      title: newTitle.trim(),
      content: newContent.trim(),
      createdAt: new Date().toLocaleString(),
      voice: newVoice,
      tone: newTone
    };

    setRecords((prev) => [newRec, ...prev]);
    addLog("success", `Created test record: "${newRec.title}" with preset ${newRec.voice}`);
    
    // Reset fields
    setNewTitle("");
    setNewContent("");
    setIsAddingFormOpen(false);
  };

  // Delete individual record
  const handleDeleteRecord = (id: string, title: string) => {
    if (activePlaybackId === id && audioPlaybackRef.current) {
      audioPlaybackRef.current.stop();
      audioPlaybackRef.current = null;
      setActivePlaybackId(null);
    }
    setRecords((prev) => prev.filter((r) => r.id !== id));
    addLog("warn", `Record "${title}" deleted from current database memory.`);
  };

  // Trigger download of record text
  const downloadRecordJson = (record: TestRecord) => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(record, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `${record.title.toLowerCase().replace(/\s+/g, "_")}_backup.json`);
    dlAnchorElem.click();
    addLog("success", `Downloaded standalone backup envelope for "${record.title}".`);
  };

  // Backup active records array list
  const triggerDatabaseBackup = () => {
    if (records.length === 0) {
      addLog("warn", "Current database is empty. Created a blank backup file.");
    }
    const backupData = {
      app: "Test Record & Speech Synthesizer",
      version: "1.0.0",
      backedAt: new Date().toISOString(),
      recordCount: records.length,
      records
    };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `database_backup_${Date.now()}.json`);
    dlAnchorElem.click();
    addLog("success", `Successfully exported database backup file containing ${records.length} records.`);
  };

  // Restore Database via local pre-loaded preset (Autosave checkpoint)
  const triggerAutosaveRestore = () => {
    setRecords(INITIAL_RECORDS);
    addLog("success", `Restore Operation Successful! Boom, ${INITIAL_RECORDS.length} standard records recovered from local system cache.`);
  };

  // Restore Database via JSON File Upload
  const handleFileUploadRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const file = e.target.files?.[0];
    if (!file) return;

    fileReader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        let importedRecords: TestRecord[] = [];

        // Validate structure
        if (parsed.records && Array.isArray(parsed.records)) {
          importedRecords = parsed.records;
        } else if (Array.isArray(parsed)) {
          importedRecords = parsed;
        } else if (parsed.id && parsed.title && parsed.content) {
          // Individual record import
          importedRecords = [parsed];
        } else {
          throw new Error("Invalid schema structure. Must contain a 'records' array or represent a valid backup JSON.");
        }

        // Validate record attributes
        const validated: TestRecord[] = importedRecords.map((r: any, idx: number) => {
          return {
            id: r.id || `restored-rec-${Date.now()}-${idx}`,
            title: r.title || `Restored Record #${idx + 1}`,
            content: r.content || "",
            createdAt: r.createdAt || new Date().toLocaleString(),
            voice: r.voice || "Kore",
            tone: r.tone || "cheerful",
            audioBase64: r.audioBase64 || undefined
          };
        });

        setRecords((prev) => {
          // Merge avoiding identical ids
          const existingIds = new Set(prev.map(p => p.id));
          const uniqueImported = validated.filter(v => !existingIds.has(v.id));
          return [...uniqueImported, ...prev];
        });

        addLog("success", `Database Restore Complete! Loaded ${validated.length} record(s) from uploaded backup JSON file.`);
      } catch (err: any) {
        addLog("error", `Failed to parse upload: ${err.message || "Invalid JSON syntax structure."}`);
      }
    };
    fileReader.readAsText(file);
    // Reset file input value to allow uploading same file
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Clear active records
  const handleClearRecords = () => {
    if (activePlaybackId && audioPlaybackRef.current) {
      audioPlaybackRef.current.stop();
      audioPlaybackRef.current = null;
      setActivePlaybackId(null);
    }
    setRecords([]);
    addLog("warn", "Active SQLite/Local buffer cleared. Current layout is empty. Ready for restore testing!");
  };

  // Clear operating logs console
  const handleClearLogs = () => {
    setLogs([
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        type: "info",
        message: "Operation history logs purged by user."
      }
    ]);
  };

  // Filter records based on typing
  const filteredRecords = records.filter(r => 
    r.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.voice.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Filter logs for different status tabs
  const filteredLogs = logs.filter(log => {
    if (activeLogTab === "all") return true;
    if (activeLogTab === "system") return log.type === "info" || log.type === "error";
    if (activeLogTab === "audio") return log.type === "audio";
    if (activeLogTab === "database") return log.type === "success" || log.type === "warn";
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8 max-w-7xl mx-auto flex flex-col justify-between gap-6">
      
      {/* 1. Header block: styled dynamically using the Bento header rules */}
      <header className="flex flex-col md:flex-row justify-between items-center bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white animate-pulse">
            <Volume2 size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Speech Synthesizer <span className="text-indigo-400 font-light font-display italic text-lg">& Database Logs</span>
            </h1>
            <p className="text-xs text-slate-500 uppercase tracking-widest font-semibold">
              Vocalizing Technical Workflows & Local DB Snapshots
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active USB Debugging Simulation state */}
          <div className="flex items-center gap-2 bg-slate-950 px-3.5 py-1.5 rounded-full border border-slate-800">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.7)] animate-ping"></div>
            <span className="text-[10px] font-mono uppercase tracking-wide text-stone-300">
              ADB Status: Online
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={triggerDatabaseBackup}
              className="flex items-center gap-1.5 text-slate-300 bg-slate-850 hover:bg-slate-800 hover:text-white border border-slate-800 duration-150 py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
              title="Download entire records DB as generic JSON"
            >
              <FileDown size={13} /> Backup
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 text-white bg-indigo-600 hover:bg-indigo-500 duration-150 py-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer"
              title="Upload any JSON backup to restore state"
            >
              <UploadCloud size={13} /> Restore
            </button>
            <input 
              ref={fileInputRef}
              type="file" 
              accept=".json" 
              onChange={handleFileUploadRestore} 
              className="hidden" 
            />
          </div>
        </div>
      </header>

      {/* Global Error Notice */}
      {errorMessage && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs text-red-200 flex items-start gap-2.5 animate-fadeIn">
          <AlertTriangle className="text-red-400 shrink-0 mt-0.5 animate-bounce" size={16} />
          <div>
            <p className="font-semibold text-rose-300">Voice Generation Timeout or Error</p>
            <p className="mt-0.5">{errorMessage}</p>
            <p className="mt-1.5 text-[10px] text-red-400/80 font-mono">Ensure GEMINI_API_KEY is configured in your Secrets panel inside Google AI Studio.</p>
          </div>
        </div>
      )}

      {/* 2. Master Bento Grid Layout (12 cols) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-grow">
        
        {/* Bento Cell 1: Active Test Records Management (col-span-8, row-span-4) */}
        <div className="col-span-12 md:col-span-8 bg-slate-900 border border-slate-800 rounded-3xl p-6 relative flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                  Active Script Records ({filteredRecords.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">Filter records and trigger real-time playback</p>
              </div>

              <button
                onClick={() => setIsAddingFormOpen(!isAddingFormOpen)}
                className="flex items-center gap-1.5 text-xs font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 hover:bg-indigo-500/20 duration-150 py-1.5 px-3 rounded-xl"
              >
                <Plus size={14} /> {isAddingFormOpen ? "Close Record Board" : "Add Record"}
              </button>
            </div>

            {/* Form inside Bento with rich slate input decoration */}
            <AnimatePresence>
              {isAddingFormOpen && (
                <motion.form 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddNewRecord}
                  className="overflow-hidden border-b border-slate-800 pb-5 mb-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Record ID Title</label>
                      <input 
                        type="text" 
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="e.g. Android Emulator Log"
                        className="w-full text-xs font-medium bg-slate-950 border border-slate-800 text-slate-100 rounded-xl py-2 px-3 focus:outline-none focus:border-indigo-500 duration-150"
                        required
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Voice Accent</label>
                        <select
                          value={newVoice}
                          onChange={(e: any) => setNewVoice(e.target.value)}
                          className="w-full text-xs bg-slate-950 border border-slate-800 text-slate-100 rounded-xl py-2 px-2.5 focus:outline-none focus:border-indigo-500 font-mono"
                        >
                          {PREBUILT_VOICES.map((v) => (
                            <option key={v.name} value={v.name}>{v.name} ({v.gender === "Female" ? "F" : "M"})</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Tone</label>
                        <select
                          value={newTone}
                          onChange={(e: any) => setNewTone(e.target.value)}
                          className="w-full text-xs bg-slate-950 border border-slate-800 text-slate-100 rounded-xl py-2 px-2.5 focus:outline-none focus:border-indigo-500 font-mono"
                        >
                          {SPEAKING_TONES.map((t) => (
                            <option key={t.name} value={t.name}>{t.label.split(" ")[0]}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Speech Content Script</label>
                    <textarea 
                      value={newContent}
                      onChange={(e) => setNewContent(e.target.value)}
                      placeholder="Write description or system text to translate into vocal waveforms..."
                      className="w-full text-xs bg-slate-950 border border-slate-800 text-slate-100 rounded-xl py-2.5 px-3 h-20 focus:outline-none focus:border-indigo-500 resize-none"
                      required
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingFormOpen(false)}
                      className="text-slate-400 hover:text-slate-200 text-xs py-1.5 px-3"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs py-1.5 px-4 rounded-xl transition-all"
                    >
                      Save Script Record
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Quick Record Search input with dark design */}
            <div className="relative mb-4">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                <Search size={14} />
              </span>
              <input
                type="text"
                placeholder="Filter scripts by title, description or presets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 text-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 duration-150"
              />
            </div>

            {/* Empty state */}
            {filteredRecords.length === 0 ? (
              <div className="py-12 bg-slate-950/40 rounded-2xl border border-slate-800 border-dashed text-center">
                <BadgeAlert className="mx-auto text-slate-700 mb-2" size={36} />
                <p className="text-slate-300 text-sm font-medium">No system records live</p>
                <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
                  The active record buffer is empty. You can simulate the restore feature from our manual backups or fast local system cache!
                </p>
                
                <div className="mt-4 flex justify-center gap-2.5">
                  <button
                    onClick={triggerAutosaveRestore}
                    className="flex items-center gap-1.5 border border-indigo-500/20 text-indigo-300 bg-indigo-500/10 rounded-xl py-1.5 px-3 text-xs font-mono font-medium hover:bg-indigo-500/20 duration-150"
                  >
                    <RefreshCw size={12} /> Restore Presets
                  </button>
                </div>
              </div>
            ) : (
              /* Records Loop */
              <div className="space-y-3.5 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                <AnimatePresence initial={false}>
                  {filteredRecords.map((record) => {
                    const isGenerating = isGeneratingId === record.id;
                    const isPlaying = activePlaybackId === record.id;
                    const hasAudio = !!record.audioBase64;

                    return (
                      <motion.div
                        key={record.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className={`rounded-2xl p-4 border transition-all duration-150 ${isPlaying ? "border-indigo-500 bg-slate-950" : "border-slate-800/80 bg-slate-950/35 hover:bg-slate-950/60"}`}
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div>
                            <h3 className="text-white text-sm font-bold flex items-center gap-2">
                              {record.title}
                              {hasAudio && (
                                <span className="bg-indigo-500/15 text-indigo-300 border border-indigo-500/20 text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping"></span>
                                  Speech cached
                                </span>
                              )}
                            </h3>
                            <span className="text-[10px] text-slate-500 font-mono block mt-0.5">{record.createdAt}</span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => downloadRecordJson(record)}
                              className="text-slate-500 hover:text-slate-300 p-1.5 duration-100"
                              title="Export record JSON"
                            >
                              <FileDown size={14} />
                            </button>
                            <button
                              onClick={() => handleDeleteRecord(record.id, record.title)}
                              className="text-slate-500 hover:text-rose-400 p-1.5 duration-100"
                              title="Delete record locally"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <p className="text-slate-300 text-xs leading-relaxed mb-3.5 font-light bg-slate-950/60 p-3 rounded-2xl border border-slate-800/60 italic">
                          "{record.content}"
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
                          {/* Audio configuration indicators */}
                          <div className="flex gap-2 text-[10px] font-mono">
                            <span className="bg-slate-900 border border-slate-800 px-2 py-1 text-slate-400 rounded-lg">
                              Voice: <strong className="text-indigo-400 font-bold">{record.voice}</strong>
                            </span>
                            <span className="bg-slate-900 border border-slate-800 px-2 py-1 text-slate-400 rounded-lg">
                              Tone: <strong className="text-indigo-400 font-bold capitalize">{record.tone}</strong>
                            </span>
                          </div>

                          {/* Sound execution tools */}
                          <div className="flex items-center gap-2">
                            {hasAudio ? (
                              <>
                                <button
                                  onClick={() => playBufferedAudio(record.id, record.audioBase64!)}
                                  className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold tracking-wide duration-150 cursor-pointer ${isPlaying ? "bg-red-600 hover:bg-red-500 text-white" : "bg-indigo-600 hover:bg-indigo-500 text-white"}`}
                                >
                                  {isPlaying ? <Square size={11} className="fill-white" /> : <Play size={11} className="fill-white" />}
                                  {isPlaying ? "Stop" : "Play Voice"}
                                </button>

                                <button
                                  onClick={() => downloadWavFile(record.audioBase64!, `${record.title.toLowerCase().replace(/\s+/g, "_")}.wav`)}
                                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white font-medium py-1.5 px-2 duration-150 border border-slate-800/60 rounded-lg hover:border-slate-700 bg-slate-900/30"
                                  title="Download synthesized WAV file"
                                >
                                  <Download size={12} /> .WAV
                                </button>

                                <button
                                  onClick={() => downloadMp3File(record.audioBase64!, `${record.title.toLowerCase().replace(/\s+/g, "_")}.mp3`)}
                                  className="flex items-center gap-1.5 text-[11px] text-indigo-400 hover:text-indigo-300 font-bold py-1.5 px-2 duration-150 border border-indigo-500/10 rounded-lg hover:border-indigo-500/25 bg-indigo-500/5"
                                  title="Download synthesized MP3 version"
                                >
                                  <Download size={12} /> .MP3
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => generateSpeech(record)}
                                disabled={isGenerating}
                                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 text-white font-bold py-1.5 px-3.5 rounded-xl text-xs duration-150 cursor-pointer"
                              >
                                {isGenerating ? (
                                  <>
                                    <Loader2 className="animate-spin" size={12} />
                                    Vocalizing...
                                  </>
                                ) : (
                                  <>
                                    <Sparkles size={12} />
                                    Synthesize Speech
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Interactive dynamic waveform visualization when playing */}
                        {isPlaying && (
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-3 bg-slate-950 rounded-xl p-2.5 flex items-center justify-between gap-1 overflow-hidden border border-indigo-500/10"
                          >
                            <span className="text-[9px] font-mono text-indigo-400 shrink-0">WAV PCM 24khz</span>
                            <div className="flex items-end h-6 gap-0.5 flex-grow justify-center px-4">
                              {[...Array(24)].map((_, i) => (
                                <motion.div
                                  key={i}
                                  animate={{
                                    height: [
                                      "4px", 
                                      `${3 + Math.floor(Math.sin((i + Date.now()/100)) * 14 + 6)}px`, 
                                      "4px"
                                    ]
                                  }}
                                  transition={{
                                    repeat: Infinity,
                                    duration: 0.4 + (i % 6) * 0.08,
                                    ease: "easeInOut"
                                  }}
                                  className="w-1 bg-indigo-400 rounded-t-sm"
                                />
                              ))}
                            </div>
                            <span className="text-[9px] font-mono text-slate-500 shrink-0 select-none">Voice active</span>
                          </motion.div>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="absolute bottom-4 right-4 text-[10px] text-slate-600 italic">
            Bento Card #1
          </div>
        </div>

        {/* Column Right side groups: Voice Engine lists AND beautiful Playback Preview widget */}
        <div className="col-span-12 md:col-span-4 flex flex-col gap-6">
          
          {/* Bento Cell 2: Voice Engine List selection preset overview (col-span-4, row-span-2) */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-2">
                Voice Engine Accent Presets
              </h2>
              <p className="text-[11px] text-slate-500 leading-relaxed mb-4">
                Available prebuilt vocal profiles bundled inside the server-side synthesis model
              </p>

              <div className="space-y-2 max-h-[190px] overflow-y-auto pr-1 custom-scrollbar">
                {PREBUILT_VOICES.map((v) => {
                  const isUsedForForm = newVoice === v.name;
                  return (
                    <div 
                      key={v.name}
                      onClick={() => {
                        setNewVoice(v.name);
                        addLog("info", `Selected voice preset accent to write new logs: ${v.name}`);
                      }}
                      className={`p-2.5 border rounded-xl flex items-center justify-between cursor-pointer duration-100 ${isUsedForForm ? "bg-indigo-500/10 border-indigo-500/40 text-indigo-300" : "bg-slate-950/40 border-slate-800 text-slate-400 hover:text-slate-300"}`}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs font-bold">{v.name} ({v.gender})</span>
                        <span className="text-[9px] opacity-75 font-mono">{v.desc}</span>
                      </div>
                      
                      {isUsedForForm ? (
                        <div className="w-5 h-5 bg-indigo-500/30 rounded-full flex items-center justify-center text-indigo-400">
                          <CheckCircle2 size={12} />
                        </div>
                      ) : (
                        <span className="text-[9px] uppercase font-mono tracking-wider opacity-50 px-1 py-0.5 rounded bg-slate-900/60 border border-slate-800/80">
                          Use Accent
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick database triggers mapped nicely into Bento Grid utilities */}
            <div className="border-t border-slate-800/80 pt-4 mt-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Quick Recovery Tests
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={triggerAutosaveRestore}
                  className="flex items-center justify-center gap-1.5 border border-indigo-500/20 text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 py-2.5 px-3 rounded-xl text-[11px] font-mono font-medium duration-150 cursor-pointer"
                  title="Simulate Restore procedure"
                >
                  <RefreshCw size={12} className="animate-spin-slow" /> Restore Presets
                </button>

                <button
                  onClick={handleClearRecords}
                  className="flex items-center justify-center gap-1.5 border border-rose-500/20 text-rose-400 bg-rose-500/5 hover:bg-rose-500/12 py-2.5 px-3 rounded-xl text-[11px] font-mono font-medium duration-150 cursor-pointer"
                  title="Purge active dataset to zero records"
                >
                  <Trash2 size={12} /> Pure Clear DB
                </button>
              </div>
            </div>
          </div>

          {/* Bento Cell 5: Selection Reader & Live TTS Adjusters (col-span-4) */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"></div>
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                  Live Selection Reader
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Highlight text elements anywhere on the screen, then trigger localized read-aloud or cloud MP3 caching.
              </p>
            </div>

            {/* Selected Text Capture Area */}
            <div className="bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800/80">
              <span className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Selected Text Capture
              </span>
              {selectedText ? (
                <div>
                  <blockquote className="text-xs text-slate-300 italic line-clamp-3 mb-3 bg-slate-950 p-2.5 rounded-xl border border-slate-900 leading-relaxed border-l-2 border-indigo-500 max-h-[80px] overflow-y-auto">
                    "{selectedText}"
                  </blockquote>
                  <div className="flex gap-2">
                    <button
                      onClick={() => speakLocalSpeech(selectedText)}
                      className={`flex-1 flex items-center justify-center gap-1.5 text-[11px] font-bold py-2 px-2 rounded-xl duration-150 cursor-pointer ${isPlayingLocal ? "bg-red-600 hover:bg-red-500 text-white" : "bg-indigo-600 hover:bg-indigo-500 text-white"}`}
                    >
                      {isPlayingLocal ? <Square size={10} className="fill-white" /> : <Play size={10} className="fill-white" />}
                      Speak Selection
                    </button>
                    
                    <button
                      onClick={() => handleCustomSelectionGeminiTTS(selectedText, "Synthesized Selection")}
                      disabled={isGeneratingCustomText}
                      className="flex-1 flex items-center justify-center gap-1 text-[11px] font-bold bg-slate-900 border border-slate-800 hover:border-slate-700 text-indigo-400 py-2 px-2 rounded-xl duration-150 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingCustomText ? (
                        <>
                          <Loader2 className="animate-spin" size={10} />
                          Caching...
                        </>
                      ) : (
                        <>
                          <Sparkles size={10} />
                          Cloud MP3
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center text-[11px] text-slate-500 leading-relaxed">
                  <p className="font-medium text-slate-400">No active selection</p>
                  <p className="mt-0.5">Highlight any word, phrase, or sentence on this screen to capture it here!</p>
                </div>
              )}
            </div>

            {/* Read Entire Screen trigger */}
            <button
              onClick={speakEntireContent}
              className="flex items-center justify-center gap-2 bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-500/20 text-indigo-300 font-bold text-xs py-2 px-4 rounded-xl duration-150 cursor-pointer"
            >
              <AudioLines size={13} className="animate-pulse" />
              Read Entire Screen Scripts
            </button>

            {/* Adjusters: Speed (Rate), Pitch and Local voice Selection */}
            <div className="border-t border-slate-800/80 pt-3.5 space-y-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Audio Reader Controls
              </span>

              {/* Speech Rate Slider */}
              <div>
                <div className="flex justify-between items-center text-[10px] text-slate-400 mb-1 font-mono">
                  <span>Speed Multiplier</span>
                  <span className="text-indigo-400 font-bold">{speechRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                  className="w-full accent-indigo-500 h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              {/* Speech Pitch Slider */}
              <div>
                <div className="flex justify-between items-center text-[10px] text-slate-400 mb-1 font-mono">
                  <span>Voice Pitch Depth</span>
                  <span className="text-indigo-400 font-bold">{speechPitch.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.1"
                  value={speechPitch}
                  onChange={(e) => setSpeechPitch(parseFloat(e.target.value))}
                  className="w-full accent-indigo-500 h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              {/* Native Voice Selector */}
              {availableLocalVoices.length > 0 && (
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1 font-mono">Voice Profile Engine</label>
                  <select
                    value={localSynthesisVoice?.name || ""}
                    onChange={(e) => {
                      const voice = availableLocalVoices.find(v => v.name === e.target.value);
                      if (voice) setLocalSynthesisVoice(voice);
                    }}
                    className="w-full text-[11px] bg-slate-950 border border-slate-800 text-slate-300 rounded-xl py-2 px-2 outline-none focus:border-indigo-500 font-mono truncate cursor-pointer"
                  >
                    {availableLocalVoices
                      .filter(v => v.lang.startsWith("en") || v.lang.startsWith("es") || v.lang.startsWith("fr") || v.lang.startsWith("it"))
                      .slice(0, 12)
                      .map((voice) => (
                        <option key={voice.name} value={voice.name}>
                          {voice.name} ({voice.lang})
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Bento Cell 3: Atmospheric Preview Graphic Card (col-span-4, row-span-2) */}
          <div className="bg-indigo-600 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between min-h-[190px] shadow-2xl shadow-indigo-600/10">
            <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-3xl"></div>
            
            <div>
              <h2 className="text-xs font-bold text-white/70 uppercase tracking-wider">
                Vocalizing Wave Preview
              </h2>
              <p className="text-[10px] text-white/50 mt-0.5">Streaming 24kHz Sample Frequency Response</p>
            </div>

            {/* Simulated atmospheric waveform bars */}
            <div className="flex items-end gap-1.5 h-16 justify-center my-2">
              <motion.div animate={{ height: activePlaybackId ? ["8px", "28px", "8px"] : "12px" }} transition={{ repeat: Infinity, duration: 0.6 }} className="w-1.5 bg-white/20 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["12px", "48px", "12px"] : "20px" }} transition={{ repeat: Infinity, duration: 0.7 }} className="w-1.5 bg-white/40 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["16px", "56px", "16px"] : "28px" }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-1.5 bg-white/60 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["28px", "64px", "28px"] : "16px" }} transition={{ repeat: Infinity, duration: 0.5 }} className="w-1.5 bg-white rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["20px", "44px", "20px"] : "32px" }} transition={{ repeat: Infinity, duration: 0.9 }} className="w-1.5 bg-white/70 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["8px", "32px", "8px"] : "10px" }} transition={{ repeat: Infinity, duration: 0.4 }} className="w-1.5 bg-white/40 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["24px", "58px", "24px"] : "22px" }} transition={{ repeat: Infinity, duration: 0.7 }} className="w-1.5 bg-white/80 rounded-full" />
              <motion.div animate={{ height: activePlaybackId ? ["10px", "36px", "10px"] : "14px" }} transition={{ repeat: Infinity, duration: 0.61 }} className="w-1.5 bg-white/50 rounded-full" />
            </div>

            <div className="flex justify-between items-center text-white/90 font-mono text-xs pt-2 border-t border-white/10 mt-1">
              <span className="flex items-center gap-1">
                {activePlaybackId ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    Now Streaming
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-white/30"></span>
                    System Idle
                  </>
                )}
              </span>
              <span>
                {activePlaybackId ? "00:24 / 24khz" : "00:00 / --"}
              </span>
            </div>
          </div>

        </div>

      </div>

      {/* Bento Cell 4: System Operations Log Console (col-span-12, row-span-2) */}
      <div className="col-span-12 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Terminal className="text-emerald-400 animate-pulse" size={16} />
            <span className="font-mono text-xs font-semibold tracking-wider text-slate-300">
              SYSTEM_OPERATIONS_METADATA_LOG
            </span>
          </div>
          
          <div className="flex items-center gap-4 text-[10px] font-mono text-slate-500">
            <span>Filter active: <strong className="text-slate-300">{activeLogTab.toUpperCase()}</strong></span>
            <button
              onClick={handleClearLogs}
              className="hover:text-slate-200 transition-colors cursor-pointer uppercase font-bold text-slate-600"
              title="Clear terminal buffer"
            >
              [Purge Console]
            </button>
          </div>
        </div>

        {/* Custom Tab Filters matching Bento Terminal Layout */}
        <div className="flex flex-wrap gap-2">
          {(["all", "system", "audio", "database"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveLogTab(tab)}
              className={`text-[9px] uppercase font-mono py-1 px-3 rounded-lg border duration-100 cursor-pointer ${activeLogTab === tab ? "bg-indigo-600 border-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10" : "bg-slate-950/40 border-slate-800 text-slate-400 hover:text-slate-300"}`}
            >
              {tab} tab
            </button>
          ))}
        </div>

        {/* Terminal Line scroll box */}
        <div 
          ref={logsContainerRef}
          className="bg-slate-950 rounded-xl p-4 font-mono text-xs h-48 overflow-y-auto border border-slate-800/80 text-slate-300 custom-scrollbar space-y-1.5"
        >
          {filteredLogs.length === 0 ? (
            <div className="text-slate-600 text-center py-12 italic text-[11px]">
              -- system cache clean. waiting for backup operations or restored file logs --
            </div>
          ) : (
            filteredLogs.map((log) => {
              let categoryPrefix = "SYSTEM";
              let badgeColor = "text-emerald-400";
              
              if (log.type === "info") { categoryPrefix = "SYSTEM"; badgeColor = "text-indigo-400"; }
              if (log.type === "success") { categoryPrefix = "RESTORE"; badgeColor = "text-emerald-400"; }
              if (log.type === "warn") { categoryPrefix = "DATABASE"; badgeColor = "text-amber-400"; }
              if (log.type === "audio") { categoryPrefix = "AUDIO"; badgeColor = "text-sky-400"; }
              if (log.type === "error") { categoryPrefix = "CRITICAL"; badgeColor = "text-rose-400"; }

              return (
                <div key={log.id} className="leading-relaxed hover:bg-slate-900/40 p-1 rounded duration-75 flex items-start gap-3">
                  <span className="text-slate-600 shrink-0 select-none">[{log.timestamp}]</span>
                  <span className={`${badgeColor} font-bold shrink-0 select-none min-w-[75px]`}>{categoryPrefix}:</span>
                  <span className="break-all">{log.message}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer block */}
      <footer className="border-t border-slate-900 pt-4 text-center text-xs text-slate-500 font-mono">
        <p className="leading-relaxed">
          Google AI Studio & Bento Grid Theme • Real-time synthesis stream via Server proxy model.
        </p>
      </footer>

    </div>
  );
}
