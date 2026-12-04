import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowDownLeft, ArrowLeft, Camera, Check, CheckCheck, Code2, Copy, Download,
  Heart, Menu, MessageCircle, Moon, Pencil, Plus, Search, Send,
  Settings, Share2, Smile, Sun, Trash2, X
} from "lucide-react";
import "./style.css";

const LANGUAGES = [
  "Python", "Java", "JavaScript", "TypeScript", "C", "C++", "C#", "PHP",
  "Ruby", "Go", "Rust", "Kotlin", "Swift", "Dart", "R", "SQL", "HTML",
  "CSS", "Bash", "PowerShell", "Assembly"
];
const MODES = ["Normal", "Roast", "Friendship", "College", "Relationship", "Office"];
const REPLY_LANGUAGES = ["English", "Hinglish", "Hindi"];
const AVATAR_COLORS = ["mint", "blue", "violet", "orange"];
const CHAT_THEMES = [
  { id: "classic", name: "Classic" },
  { id: "ocean", name: "Ocean" },
  { id: "lavender", name: "Lavender" },
  { id: "sunset", name: "Sunset" }
];
const EMOJIS = ["😂", "💀", "😭", "🤡", "👀", "🔥", "💸", "☕", "🐛", "✨"];
const STORAGE_KEY = "human2code.chats.v1";
const SETTINGS_KEY = "human2code.settings.v1";
const PROFILE_KEY = "human2code.profile.v1";
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

function makeChat() {
  return { id: makeId(), title: "New chat", updatedAt: new Date().toISOString(), messages: [] };
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDay(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "TODAY";
  if (date.toDateString() === yesterday.toDateString()) return "YESTERDAY";
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }).toUpperCase();
}

function getPartialField(text, key) {
  const match = text.match(new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`));
  if (!match) return "";
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    return match[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
}

function ProfileAvatar({ profile, initials, large = false }) {
  return (
    <span className={`profile-avatar avatar-${profile.color}${large ? " profile-avatar-large" : ""}`}>
      {profile.photo ? <img src={profile.photo} alt="" /> : initials}
    </span>
  );
}

function App() {
  const [chats, setChats] = useState(() => {
    const saved = readStorage(STORAGE_KEY, []);
    return Array.isArray(saved) && saved.length ? saved : [makeChat()];
  });
  const [activeId, setActiveId] = useState(() => {
    const saved = readStorage(STORAGE_KEY, []);
    return Array.isArray(saved) && saved.length ? saved[0]?.id : null;
  });
  const [settings, setSettings] = useState(() => ({
    language: "Python",
    mode: "Normal",
    direction: "human-to-coder",
    replyLanguage: "English",
    theme: "light",
    ...readStorage(SETTINGS_KEY, {})
  }));
  const [profile, setProfile] = useState(() => ({
    name: "You",
    about: "Here for the jokes, not production bugs.",
    color: "mint",
    photo: "",
    ...readStorage(PROFILE_KEY, {})
  }));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingReply, setStreamingReply] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [toast, setToast] = useState("");
  const [cloudUser, setCloudUser] = useState(null);
  const [cloudReady, setCloudReady] = useState(!supabase);
  const [aiStatus, setAiStatus] = useState("checking");
  const composerRef = useRef(null);
  const endRef = useRef(null);
  const activeChat = chats.find(chat => chat.id === activeId) || chats[0];
  const conversationDate = activeChat?.messages[0]?.createdAt || activeChat?.updatedAt || new Date().toISOString();
  const profileInitials = profile.name.trim().split(/\s+/).slice(0, 2)
    .map(part => part[0]).join("").toUpperCase() || "Y";

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); }, [chats]);
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }, [settings]);
  useEffect(() => { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); }, [profile]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: "smooth" }); }, [activeChat?.messages, busy, streamingReply]);
  useEffect(() => {
    if (chats.length && !chats.some(chat => chat.id === activeId)) setActiveId(chats[0].id);
  }, [chats, activeId]);
  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(response => response.json())
      .then(data => { if (active) setAiStatus(data.aiConfigured ? "online" : "not-configured"); })
      .catch(() => { if (active) setAiStatus("offline"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    async function restoreCloudHistory() {
      try {
        let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) {
          const anonymous = await supabase.auth.signInAnonymously();
          if (anonymous.error) throw anonymous.error;
          sessionData = { session: anonymous.data.session };
        }
        const user = sessionData.session.user;
        const { data: rows, error: chatsError } = await supabase
          .from("conversations")
          .select("id,title,updated_at,messages")
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false });
        if (chatsError) throw chatsError;
        if (!active) return;
        const remoteChats = (rows || []).map(row => ({
          id: row.id,
          title: row.title,
          updatedAt: row.updated_at,
          messages: Array.isArray(row.messages) ? row.messages : []
        }));
        if (remoteChats.length) {
          setChats(currentChats => {
            const merged = new Map(currentChats.map(chat => [chat.id, chat]));
            for (const remote of remoteChats) {
              const local = merged.get(remote.id);
              if (!local || new Date(remote.updatedAt) > new Date(local.updatedAt)) merged.set(remote.id, remote);
            }
            return [...merged.values()].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
          });
          setActiveId(current => current || remoteChats[0].id);
        }
        setCloudUser(user);
      } catch (cloudError) {
        if (active) setError(`Cloud history is unavailable; this device still saves chats locally. ${cloudError.message}`);
      } finally {
        if (active) setCloudReady(true);
      }
    }
    restoreCloudHistory();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!supabase || !cloudReady || !cloudUser) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      const { error: saveError } = await supabase.from("conversations").upsert(
        chats.map(chat => ({
          id: chat.id,
          user_id: cloudUser.id,
          title: chat.title,
          updated_at: chat.updatedAt,
          messages: chat.messages
        })),
        { onConflict: "id" }
      );
      if (saveError && active) setError(`Cloud history could not be saved: ${saveError.message}`);

      const savedJokes = chats.flatMap(chat => chat.messages
        .filter(message => message.role === "assistant" && message.favorite)
        .map(message => ({
          id: message.id,
          user_id: cloudUser.id,
          conversation_id: chat.id,
          conversation_title: chat.title,
          joke: message
        })));
      if (savedJokes.length) {
        const { error: favoriteError } = await supabase.from("saved_jokes").upsert(savedJokes, { onConflict: "id" });
        if (favoriteError && active) setError(`Saved jokes could not be synced: ${favoriteError.message}`);
      }
      const { data: storedFavorites, error: listError } = await supabase
        .from("saved_jokes").select("id").eq("user_id", cloudUser.id);
      if (listError && active) setError(`Saved jokes could not be synced: ${listError.message}`);
      if (storedFavorites && active) {
        const currentIds = new Set(savedJokes.map(joke => joke.id));
        const staleIds = storedFavorites.map(joke => joke.id).filter(id => !currentIds.has(id));
        if (staleIds.length) {
          const { error: deleteError } = await supabase.from("saved_jokes")
            .delete().eq("user_id", cloudUser.id).in("id", staleIds);
          if (deleteError && active) setError(`A saved joke could not be removed: ${deleteError.message}`);
        }
      }
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [chats, cloudReady, cloudUser]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const filteredChats = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...chats]
      .filter(chat => !query || chat.title.toLowerCase().includes(query) ||
        chat.messages.some(message => [message.content, message.code, message.punchline]
          .some(part => part?.toLowerCase().includes(query))))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }, [chats, search]);
  const favorites = useMemo(() => chats.flatMap(chat =>
    chat.messages.filter(message => message.role === "assistant" && message.favorite)
      .map(message => ({ ...message, chatTitle: chat.title, chatId: chat.id }))
  ), [chats]);

  function updateChat(chatId, updater) {
    setChats(current => current.map(chat => chat.id === chatId
      ? { ...updater(chat), updatedAt: new Date().toISOString() }
      : chat));
  }

  function newChat() {
    const chat = makeChat();
    setChats(current => [chat, ...current]);
    setActiveId(chat.id);
    setDraft("");
    setEditingId(null);
    setError("");
    setSidebarOpen(false);
  }

  function deleteChat(chatId) {
    const remaining = chats.filter(chat => chat.id !== chatId);
    const replacement = remaining.length ? remaining : [makeChat()];
    setChats(replacement);
    if (supabase && cloudUser) {
      void supabase.from("conversations").delete().eq("id", chatId).eq("user_id", cloudUser.id)
        .then(({ error: deleteError }) => { if (deleteError) setError(`Chat could not be removed from cloud history: ${deleteError.message}`); });
    }
    if (activeId === chatId) setActiveId(replacement[0].id);
    setToast("Chat deleted");
  }

  async function requestTranslation(chatId, userMessage, context) {
    setBusy(true);
    setStreamingReply(null);
    setError("");
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentence: userMessage.content,
          language: settings.language,
          replyLanguage: settings.replyLanguage,
          mode: settings.mode,
          direction: settings.direction,
          history: context
        })
      });
      if (!response.ok) {
        let failure;
        try {
          failure = await response.json();
        } catch {
          throw new Error("The server returned an invalid response.");
        }
        throw new Error(failure.error || "The AI could not reply.");
      }

      let data;
      if (response.headers.get("content-type")?.includes("text/event-stream")) {
        if (!response.body) throw new Error("The server did not start a response stream.");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let generatedText = "";
        let streamedResult = null;
        function consumeEvent(event) {
          const payloadText = event.split(/\r?\n/).find(line => line.startsWith("data:"))?.slice(5).trim();
          if (!payloadText) return;
          const payload = JSON.parse(payloadText);
          if (payload.type === "error") throw new Error(payload.error);
          if (payload.type === "delta") {
            generatedText += payload.text;
            setStreamingReply({
              intro: getPartialField(generatedText, "intro"),
              code: getPartialField(generatedText, "code"),
              punchline: getPartialField(generatedText, "punchline")
            });
          }
          if (payload.type === "complete") streamedResult = payload.result;
        }
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() || "";
          events.forEach(consumeEvent);
        }
        buffer += decoder.decode();
        if (buffer.trim()) consumeEvent(buffer);
        if (!streamedResult) throw new Error("The AI stream ended before the reply was complete.");
        data = streamedResult;
      } else {
        try {
          data = await response.json();
        } catch {
          throw new Error("The server returned an invalid response.");
        }
      }
      const reply = {
        id: makeId(),
        role: "assistant",
        content: data.intro || "",
        code: data.code || "",
        punchline: data.punchline || "",
        direction: settings.direction,
        language: settings.language,
        createdAt: new Date().toISOString()
      };
      updateChat(chatId, current => ({ ...current, messages: [...current.messages, reply] }));
    } catch (requestError) {
      setError(requestError.message || "Could not connect to B CODE.");
    } finally {
      setStreamingReply(null);
      setBusy(false);
    }
  }

  async function sendMessage(overrideText) {
    const text = (overrideText ?? draft).trim();
    if (!text || busy || !activeChat) return;

    const existingIndex = editingId
      ? activeChat.messages.findIndex(message => message.id === editingId)
      : -1;
    const userMessage = {
      id: editingId || makeId(),
      role: "user",
      content: text,
      createdAt: new Date().toISOString()
    };
    const priorMessages = existingIndex >= 0
      ? activeChat.messages.slice(0, existingIndex)
      : activeChat.messages;
    const context = priorMessages.slice(-12).map(message => ({
      role: message.role,
      content: message.content,
      code: message.code,
      punchline: message.punchline
    }));
    const messages = [...priorMessages, userMessage];
    updateChat(activeChat.id, current => ({
      ...current,
      title: priorMessages.length ? current.title : text.slice(0, 42),
      messages
    }));
    setDraft("");
    setEditingId(null);
    setEmojiOpen(false);
    composerRef.current?.focus();
    await requestTranslation(activeChat.id, userMessage, context);
  }

  async function regenerate(message) {
    if (busy) return;
    const index = activeChat.messages.findIndex(item => item.id === message.id);
    if (index < 0 || message.role !== "assistant") return;
    const userMessage = [...activeChat.messages.slice(0, index)].reverse().find(item => item.role === "user");
    if (!userMessage) return;
    const context = activeChat.messages.slice(0, index - 1).slice(-12).map(item => ({
      role: item.role, content: item.content, code: item.code, punchline: item.punchline
    }));
    updateChat(activeChat.id, current => ({ ...current, messages: current.messages.slice(0, index) }));
    await requestTranslation(activeChat.id, userMessage, context);
  }

  function editMessage(message) {
    setDraft(message.content);
    setEditingId(message.id);
    setError("");
    composerRef.current?.focus();
  }

  async function copyText(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    const node = document.createElement("textarea");
    node.value = text;
    node.style.position = "fixed";
    node.style.opacity = "0";
    document.body.appendChild(node);
    node.select();
    const copied = document.execCommand("copy");
    node.remove();
    if (!copied) throw new Error("Copy failed");
  }

  async function copyCode(code) {
    try {
      await copyText(code);
      setToast("Code copied");
    } catch {
      setError("Could not copy. Please select the code manually.");
    }
  }

  function shareMessage(message) {
    const shareText = [message.content, message.code, message.punchline, "— B CODE 😂"].filter(Boolean).join("\n\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
  }

  function downloadChat() {
    const text = activeChat.messages.map(message => {
      const who = message.role === "user" ? "You" : "B CODE";
      return `${who} (${formatTime(message.createdAt)}):\n${[message.content, message.code, message.punchline].filter(Boolean).join("\n\n")}`;
    }).join("\n\n--------------------\n\n");
    const blob = new Blob([`${activeChat.title}\n\n${text}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeChat.title.replace(/[^a-z0-9-]/gi, "-").slice(0, 42) || "b-code-chat"}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    setToast("Conversation downloaded");
  }

  function toggleFavorite(messageId) {
    updateChat(activeChat.id, chat => ({
      ...chat,
      messages: chat.messages.map(message =>
        message.id === messageId ? { ...message, favorite: !message.favorite } : message
      )
    }));
  }

  function clearConversations() {
    if (!window.confirm("Delete all conversations saved on this device? This cannot be undone.")) return;
    const fresh = makeChat();
    setChats([fresh]);
    setActiveId(fresh.id);
    if (supabase && cloudUser) {
      void Promise.all([
        supabase.from("conversations").delete().eq("user_id", cloudUser.id),
        supabase.from("saved_jokes").delete().eq("user_id", cloudUser.id)
      ]).then(results => {
        const failed = results.find(result => result.error);
        if (failed) setError(`Cloud history could not be cleared: ${failed.error.message}`);
      });
    }
    setFavoritesOpen(false);
    setToast("All chats cleared");
  }

  function insertEmoji(emoji) {
    const node = composerRef.current;
    const start = node?.selectionStart ?? draft.length;
    const end = node?.selectionEnd ?? draft.length;
    setDraft(current => `${current.slice(0, start)}${emoji}${current.slice(end)}`);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      node?.focus();
      node?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function handleProfilePhoto(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProfileError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("Profile photos must be 5 MB or smaller.");
      return;
    }

    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width > 8000 || bitmap.height > 8000 || bitmap.width * bitmap.height > 40_000_000) {
        throw new Error("This image is too large to use as a profile photo.");
      }
      const size = 256;
      const scale = Math.max(size / bitmap.width, size / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not process this image.");
      context.drawImage(
        bitmap,
        (size - bitmap.width * scale) / 2,
        (size - bitmap.height * scale) / 2,
        bitmap.width * scale,
        bitmap.height * scale
      );
      setProfile(current => ({ ...current, photo: canvas.toDataURL("image/jpeg", 0.82) }));
      setProfileError("");
    } catch (photoError) {
      setProfileError(photoError.message || "Could not load this photo. Try another image.");
    } finally {
      bitmap?.close();
    }
  }

  return (
    <div className={`app-shell theme-${settings.theme} chat-theme-${settings.chatTheme || "classic"}`}>
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <a className="brand" href="#" onClick={event => event.preventDefault()}>
            <span className="brand-icon"><MessageCircle size={20} /><Code2 size={12} /></span>
            <span><span className="brand-accent">B</span> CODE</span>
          </a>
          <button className="icon-btn sidebar-close" aria-label="Close chats" onClick={() => setSidebarOpen(false)}><X size={19} /></button>
        </div>
        <button className="new-chat-btn" onClick={newChat}><Plus size={18} /> New chat</button>
        <div className="sidebar-section-heading">
          <span>CHATS</span>
          <button className="icon-btn small-icon" aria-label="Search conversations" onClick={() => setSearchOpen(value => !value)}><Search size={16} /></button>
        </div>
        {searchOpen && <div className="search-wrap"><Search size={15} /><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Search chats..." /><button className="icon-btn small-icon" onClick={() => { setSearch(""); setSearchOpen(false); }} aria-label="Close search"><X size={15} /></button></div>}
        <div className="chat-list">
          {filteredChats.map(chat => (
            <button key={chat.id} className={`chat-list-item ${chat.id === activeId ? "selected" : ""}`} onClick={() => { setActiveId(chat.id); setSidebarOpen(false); }}>
              <span className="chat-avatar"><Code2 size={18} /></span>
              <span className="chat-list-copy"><strong>{chat.title}</strong><small>{chat.messages.at(-1)?.content || "Start a new conversation"}</small></span>
              <span className="chat-list-time">{chat.messages.length ? formatTime(chat.updatedAt) : ""}</span>
            </button>
          ))}
          {!filteredChats.length && <p className="empty-search">No conversations found.</p>}
        </div>
        <div className="sidebar-bottom">
          <button className="sidebar-action" onClick={() => setFavoritesOpen(true)}><Heart size={17} /> Saved jokes <span>{favorites.length}</span></button>
          <button className="sidebar-action" onClick={downloadChat}><Download size={17} /> Export this chat</button>
          <button className="sidebar-action" onClick={clearConversations}><Trash2 size={17} /> Clear conversations</button>
          <button className="profile-button" onClick={() => setProfileOpen(true)} aria-label="Edit profile">
            <ProfileAvatar profile={profile} initials={profileInitials} />
            <span className="profile-copy"><strong>{profile.name}</strong><small>{profile.about}</small></span>
            <Pencil size={15} />
          </button>
          <div className="local-note">{cloudUser ? "Chat history syncs securely with your cloud database." : "Your chat history is saved on this device."}</div>
        </div>
      </aside>

      <main className="chat-panel">
        <header className="chat-header">
          <button className="icon-btn mobile-menu" aria-label="Open chats" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button>
          <div className="assistant-avatar"><Code2 size={20} /></div>
          <div className="header-details"><strong>B CODE</strong><span className={`status-${aiStatus}`}><i /> {aiStatus === "online" ? "online · your coding bestie" : aiStatus === "not-configured" ? "AI setup needed" : aiStatus === "offline" ? "server unavailable" : "connecting..."}</span></div>
          <div className="header-tools">
            <button className="icon-btn header-tool" aria-label="Theme and settings" onClick={() => setSettingsOpen(true)}>{settings.theme === "light" ? <Moon size={19} /> : <Sun size={19} />}</button>
            <button className="icon-btn header-tool" aria-label="Download chat" onClick={downloadChat}><Download size={19} /></button>
            <button className="icon-btn header-tool" aria-label="New chat" onClick={newChat}><Plus size={21} /></button>
          </div>
        </header>

        <section className="messages-area" aria-label="Conversation">
          <div className="date-divider"><span>{formatDay(conversationDate)}</span></div>
          {!activeChat.messages.length && (
            <div className="welcome-message">
              <span className="welcome-mark"><Code2 size={27} /></span>
              <h1>Speak human.<br /><span>Reply coder.</span> 😂</h1>
              <p>{settings.replyLanguage === "Hinglish"
                ? `Hey bro! Apni life situation bhejo, main usse ${settings.language} developer humor mein translate karunga.`
                : settings.replyLanguage === "Hindi"
                  ? `नमस्ते! अपनी रोज़मर्रा की बात भेजें, मैं उसे ${settings.language} के मज़ेदार डेवलपर जोक में बदल दूँगा।`
                  : `Hey bro! Drop any life situation here and I’ll translate it into ${settings.language} developer humor.`}</p>
              <div className="starter-prompts">
                {["Bro, I am broke.", "I’ll start studying tomorrow.", "She left me on read."].map(prompt => (
                  <button key={prompt} onClick={() => sendMessage(prompt)} disabled={busy}>{prompt}<ArrowDownLeft size={14} /></button>
                ))}
              </div>
              <small>For laughs only · Code-shaped jokes are never executed</small>
            </div>
          )}
          {activeChat.messages.map(message => (
            <article key={message.id} className={`message-row ${message.role === "user" ? "from-user" : "from-ai"}`}>
              {message.role === "assistant" && <span className="message-avatar"><Code2 size={14} /></span>}
              <div className={`message-bubble ${message.role}`}>
                {message.content && <p className="message-text">{message.content}</p>}
                {message.code && (
                  <div className="code-block">
                    <div className="code-block-head"><span><Code2 size={13} /> {message.language || settings.language}</span><button onClick={() => copyCode(message.code)} aria-label="Copy code"><Copy size={14} /> Copy</button></div>
                    <pre><code>{message.code}</code></pre>
                  </div>
                )}
                {message.punchline && <p className="punchline">{message.punchline}</p>}
                <div className="message-meta">
                  {message.role === "assistant" && <div className="message-actions">
                    <button aria-label={message.favorite ? "Remove saved joke" : "Save joke"} title={message.favorite ? "Remove saved joke" : "Save joke"} onClick={() => toggleFavorite(message.id)}><Heart size={14} fill={message.favorite ? "currentColor" : "none"} /></button>
                    <button aria-label="Share on WhatsApp" title="Share on WhatsApp" onClick={() => shareMessage(message)}><Share2 size={14} /></button>
                    <button aria-label="Regenerate reply" title="Regenerate reply" onClick={() => regenerate(message)} disabled={busy}><ArrowDownLeft size={14} /></button>
                  </div>}
                  {message.role === "user" && <button className="edit-message" aria-label="Edit and resend" title="Edit and resend" onClick={() => editMessage(message)}><Pencil size={12} /></button>}
                  <time>{formatTime(message.createdAt)}</time>
                  {message.role === "user" && <CheckCheck className="read-check" size={14} />}
                </div>
              </div>
            </article>
          ))}
          {streamingReply && <article className="message-row from-ai"><span className="message-avatar"><Code2 size={14} /></span><div className="message-bubble assistant">
            {streamingReply.intro && <p className="message-text">{streamingReply.intro}</p>}
            {streamingReply.code && <div className="code-block"><div className="code-block-head"><span><Code2 size={13} /> {settings.language}</span></div><pre><code>{streamingReply.code}</code></pre></div>}
            {streamingReply.punchline && <p className="punchline">{streamingReply.punchline}</p>}
          </div></article>}
          {busy && !streamingReply && <div className="message-row from-ai"><span className="message-avatar"><Code2 size={14} /></span><div className="typing-bubble"><span /><span /><span /></div></div>}
          {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
          <div ref={endRef} />
        </section>

        <footer className="composer-wrap">
          {editingId && <div className="edit-banner"><Pencil size={13} /> Editing message <button onClick={() => { setEditingId(null); setDraft(""); }}><X size={14} /></button></div>}
          <div className="composer">
            <div className="emoji-container">
              <button className={`icon-btn composer-icon ${emojiOpen ? "active" : ""}`} aria-label="Choose emoji" onClick={() => setEmojiOpen(value => !value)}><Smile size={23} /></button>
              {emojiOpen && <div className="emoji-picker">{EMOJIS.map(emoji => <button key={emoji} onClick={() => insertEmoji(emoji)}>{emoji}</button>)}</div>}
            </div>
            <textarea
              ref={composerRef}
              value={draft}
              maxLength={500}
              rows={1}
              placeholder="Message your coding bestie..."
              aria-label="Message your coding bestie"
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
                if (event.key === "Escape") setEmojiOpen(false);
              }}
            />
            <button className="send-btn" aria-label="Send message" onClick={() => sendMessage()} disabled={!draft.trim() || busy}>
              {busy ? <span className="spinner" /> : <Send size={19} />}
            </button>
          </div>
          <div className="composer-hint">Enter to send · Shift + Enter for a new line <span>{draft.length}/500</span></div>
        </footer>
      </main>

      {sidebarOpen && <button className="mobile-backdrop" aria-label="Close chat list" onClick={() => setSidebarOpen(false)} />}
      {settingsOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
        <section className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div className="modal-head"><div><span className="modal-icon"><Settings size={19} /></span><h2 id="settings-title">Chat settings</h2></div><button className="icon-btn" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={19} /></button></div>
          <label className="setting-field">Programming language<select value={settings.language} onChange={event => setSettings(current => ({ ...current, language: event.target.value }))}>{LANGUAGES.map(language => <option key={language}>{language}</option>)}</select></label>
          <label className="setting-field">Reply language<select value={settings.replyLanguage} onChange={event => setSettings(current => ({ ...current, replyLanguage: event.target.value }))}>{REPLY_LANGUAGES.map(language => <option key={language} value={language}>{language === "Hinglish" ? "Hinglish (Hindi + English)" : language === "Hindi" ? "Hindi (हिन्दी)" : language}</option>)}</select></label>
          <label className="setting-field">Conversation mode<select value={settings.mode} onChange={event => setSettings(current => ({ ...current, mode: event.target.value }))}>{MODES.map(mode => <option key={mode}>{mode}</option>)}</select></label>
          <div className="setting-field"><span>Translation direction</span><div className="direction-switch"><button className={settings.direction === "human-to-coder" ? "chosen" : ""} onClick={() => setSettings(current => ({ ...current, direction: "human-to-coder" }))}><Code2 size={15} /> Human → Coder</button><button className={settings.direction === "coder-to-human" ? "chosen" : ""} onClick={() => setSettings(current => ({ ...current, direction: "coder-to-human" }))}><ArrowLeft size={15} /> Coder → Human</button></div></div>
          <div className="setting-field"><span>Appearance</span><div className="direction-switch"><button className={settings.theme === "light" ? "chosen" : ""} onClick={() => setSettings(current => ({ ...current, theme: "light" }))}><Sun size={15} /> Light</button><button className={settings.theme === "dark" ? "chosen" : ""} onClick={() => setSettings(current => ({ ...current, theme: "dark" }))}><Moon size={15} /> Dark</button></div></div>
          <div className="setting-field"><span>Chat theme</span><div className="chat-theme-options">{CHAT_THEMES.map(theme => <button key={theme.id} className={`chat-theme-option theme-swatch-${theme.id} ${(settings.chatTheme || "classic") === theme.id ? "chosen" : ""}`} onClick={() => setSettings(current => ({ ...current, chatTheme: theme.id }))} aria-pressed={(settings.chatTheme || "classic") === theme.id}><span />{theme.name}</button>)}</div></div>
          <p className="settings-note">{cloudUser ? "Chats and saved jokes sync to your Supabase account. Your messages are sent to Google Gemini when you chat." : "Chats and saved jokes stay in this browser. Add Supabase settings to enable secure cloud sync. Messages are sent to Google Gemini when you chat."}</p>
          <button className="modal-done" onClick={() => setSettingsOpen(false)}>Done</button>
        </section>
      </div>}
      {profileOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
        <section className="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
          <div className="modal-head"><div><span className="modal-icon"><Pencil size={18} /></span><h2 id="profile-title">Your profile</h2></div><button className="icon-btn" onClick={() => setProfileOpen(false)} aria-label="Close profile"><X size={19} /></button></div>
          <div className="profile-preview"><ProfileAvatar profile={profile} initials={profileInitials} large /><div><strong>{profile.name}</strong><span>{profile.about}</span></div></div>
          <div className="photo-controls">
            <label className="photo-upload-btn"><Camera size={16} /> Upload photo<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload profile photo" onChange={handleProfilePhoto} /></label>
            {profile.photo && <button className="photo-remove-btn" onClick={() => { setProfile(current => ({ ...current, photo: "" })); setProfileError(""); }}><Trash2 size={15} /> Remove photo</button>}
          </div>
          <p className="photo-help">JPG, PNG, or WebP · Max 5 MB. Cropped and stored on this device.</p>
          {profileError && <p className="profile-error" role="alert">{profileError}</p>}
          <label className="setting-field">Display name<input value={profile.name} maxLength={32} placeholder="What should we call you?" onChange={event => setProfile(current => ({ ...current, name: event.target.value }))} /></label>
          <label className="setting-field">About<input value={profile.about} maxLength={80} placeholder="A short status about you" onChange={event => setProfile(current => ({ ...current, about: event.target.value }))} /></label>
          <div className="setting-field"><span>Avatar color</span><div className="avatar-colors">{AVATAR_COLORS.map(color => <button key={color} className={`profile-avatar avatar-${color} ${profile.color === color ? "avatar-selected" : ""}`} onClick={() => setProfile(current => ({ ...current, color }))} aria-label={`${color} avatar`} aria-pressed={profile.color === color}>{profileInitials}</button>)}</div></div>
          <p className="settings-note">Your profile is saved only in this browser.</p>
          <button className="modal-done" onClick={() => { setProfile(current => ({ ...current, name: current.name.trim() || "You" })); setProfileOpen(false); }}>Save profile</button>
        </section>
      </div>}
      {favoritesOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setFavoritesOpen(false); }}>
        <section className="modal favorites-modal" role="dialog" aria-modal="true" aria-labelledby="favorites-title">
          <div className="modal-head"><div><span className="modal-icon"><Heart size={19} /></span><h2 id="favorites-title">Saved jokes</h2></div><button className="icon-btn" onClick={() => setFavoritesOpen(false)} aria-label="Close saved jokes"><X size={19} /></button></div>
          <div className="favorites-list">{favorites.map(item => <button key={item.id} className="favorite-item" onClick={() => { setActiveId(item.chatId); setFavoritesOpen(false); setSidebarOpen(false); }}><strong>{item.chatTitle}</strong><span>{item.punchline || item.content}</span><small>{formatTime(item.createdAt)}</small></button>)}{!favorites.length && <p className="empty-favorites">Tap the heart on an AI reply to save a joke here.</p>}</div>
        </section>
      </div>}
      {toast && <div className="toast"><Check size={15} /> {toast}</div>}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
