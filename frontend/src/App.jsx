
import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";


const API = "https://turnaround-backend.onrender.com/api";

function App() {
  
  const [conversations, setConversations] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [thinkingMode, setThinkingMode] = useState(false);
  const [editingMessageIndex, setEditingMessageIndex] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [theme, setTheme] = useState(
    () => localStorage.getItem("turnaround-theme") || "dark"
  );

  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);

  const currentChat = conversations.find(
    chat => chat.id === activeChat
  );

  // Apply theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("turnaround-theme", theme);
  }, [theme]);

  // Load saved conversations from MongoDB
  useEffect(() => {
    async function loadChats() {
      try {
        const response = await fetch(`${API}/chats`);

        if (!response.ok) {
          throw new Error("Could not load chat history");
        }

        const data = await response.json();

        const savedChats = data.map(chat => ({
          id: chat._id,
          title: chat.title,
          messages: chat.messages.map(msg => ({
            role: msg.role,
            text: msg.content
          }))
        }));

        setConversations(savedChats);
      } catch (error) {
        console.error("History loading error:", error);
      } finally {
        setHistoryLoading(false);
      }
    }

    loadChats();
  }, []);

  // Scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [currentChat?.messages, loading]);

  function newChat() {
    setActiveChat(null);
    setMessage("");
  }
async function deleteChat(chat) {
  const confirmDelete = window.confirm(
    "Are you sure you want to delete this conversation?"
  );

  if (!confirmDelete) return;

  try {
  if (chat.id) {
      const response = await fetch(
       `${API}/chats/${chat.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        throw new Error("Failed to delete chat");
      }
    }

    setConversations(prev =>
      prev.filter(c => c.id !== chat.id)
    );

    if (activeChat === chat.id) {
      setActiveChat(null);
    }

  } catch (error) {
    alert(error.message);
  }
}
async function renameChat(chat) {
  const newTitle = window.prompt("Enter new chat name:", chat.title);

  if (!newTitle || !newTitle.trim()) return;

  try {
    const response = await fetch(`${API}/chats/${chat.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        title: newTitle.trim()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Rename failed");
    }

    setConversations(prev =>
      prev.map(c =>
        c.id === chat.id
          ? { ...c, title: data.title }
          : c
      )
    );

    alert("Chat renamed successfully!");
  } catch (error) {
    console.error("Rename error:", error);
    alert(error.message);
  }
}
function stopGenerating() {
  abortControllerRef.current?.abort();
  setLoading(false);
}
  async function sendMessage() {
    if (!message.trim() || loading) return;

   const text = message.trim();
setMessage("");

// Handle editing an existing message
if (editingMessageIndex !== null && currentChat) {
  const previousMessages = currentChat.messages.slice(
    0,
    editingMessageIndex
  );

  const updatedMessages = [
    ...previousMessages,
    {
      role: "user",
      text,
      time: new Date().toLocaleTimeString()
    }
  ];

  setLoading(true);

  try {
    abortControllerRef.current = new AbortController();
    const response = await fetch(`${API}/chat`, {
      method: "POST",
      signal: abortControllerRef.current.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: updatedMessages.map(m => ({
          role: m.role,
          content: m.text
        })),
        chatId: currentChat.id,
        thinkingMode
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error || "Request failed");

    setConversations(prev =>
      prev.map(chat =>
        chat.id === currentChat.id
          ? {
              ...chat,
              messages: [
                ...updatedMessages,
                {
                  role: "assistant",
                  text: data.reply,
                  time: new Date().toLocaleTimeString()
                }
              ]
            }
          : chat
      )
    );

    setEditingMessageIndex(null);

  } catch (error) {
    alert(error.message);
  } finally {
    setLoading(false);
  }

  return;
}

const oldMessages = currentChat?.messages || [];

    // Use a temporary ID until MongoDB creates a real one
    const localId = activeChat || `temp-${Date.now()}`;

    const existingMongoId =
      currentChat && !String(currentChat.id).startsWith("temp-")
        ? currentChat.id
        : undefined;

    const userMessages = [
      ...oldMessages,
      { role: "user", text, time: new Date().toLocaleTimeString() }
    ];

    const title =
      currentChat?.title || text.slice(0, 35);

    // Immediately show the user's message
    setConversations(prev => {
      const exists = prev.some(c => c.id === localId);

      if (exists) {
        return prev.map(c =>
          c.id === localId
            ? { ...c, messages: userMessages }
            : c
        );
      }

      return [
        {
          id: localId,
          title,
          messages: userMessages
        },
        ...prev
      ];
    });

    setActiveChat(localId);
    setLoading(true);

    try {
      const response = await fetch(`${API}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
  messages: userMessages.map(m => ({
    role: m.role,
    content: m.text
  })),
  chatId: existingMongoId || null,
  thinkingMode
})
      });

      const data = await response.json();

console.log("TURNAROUND API RESPONSE:", data);

if (!response.ok) {
  throw new Error(data.error || "Request failed");
}

if (!data.chatId) {
  console.error("Missing chatId:", data);
  throw new Error("MongoDB chat ID was not returned");
}

      const finalMessages = [
        ...userMessages,
       {
  role: "assistant",
  text: data.reply,
  time: new Date().toLocaleTimeString()
}
      ];

      // Replace temporary ID with MongoDB's actual ID
      setConversations(prev => {
        const updated = prev.map(chat =>
          chat.id === localId
            ? {
                ...chat,
                id: data.chatId,
                messages: finalMessages
              }
            : chat
        );

        return updated;
      });

      setActiveChat(current =>
        current === localId ? data.chatId : current
      );

    }  catch (error) {
  if (error.name === "AbortError") {
    console.log("Generation stopped by user");
    return;
  }

  console.error("Chat error:", error);

  setConversations(prev =>
        prev.map(chat =>
          chat.id === localId
            ? {
                ...chat,
                messages: [
                  ...chat.messages,
                  {
                    role: "assistant",
                    text: "Sorry, something went wrong: " +
                      error.message
                  }
                ]
              }
            : chat
        )
      );
    } finally {
      setLoading(false);
    }
  }
async function regenerateResponse(index) {
  if (loading || !currentChat) return;

  const messages = currentChat.messages.slice(0, index);

  const lastUserMessage = messages
    .filter(m => m.role === "user")
    .length;

  if (!lastUserMessage) return;

  const userMessages = messages.map(m => ({
    role: m.role,
    content: m.text
  }));

  setLoading(true);
abortControllerRef.current = new AbortController();
  try {
    const response = await fetch(`${API}/chat`, {
      method: "POST",
      signal: abortControllerRef.current.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: userMessages,
        chatId: currentChat.id,
        thinkingMode
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error);

    setConversations(prev =>
      prev.map(chat =>
        chat.id === currentChat.id
          ? {
              ...chat,
              messages: [
                ...messages,
                { role: "assistant", text: data.reply }
              ]
            }
          : chat
      )
    );
  } catch (error) {
  if (error.name === "AbortError") {
    console.log("Generation stopped by user");
  } else {
    alert(error.message);
  }
}
  finally {
    setLoading(false);
  }
}
  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="app">

      {/* Sidebar */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brand-icon">✦</div>
          <h2>Turnaround</h2>
        </div>

        <button className="new-chat" onClick={newChat}>
          <span>＋</span> New chat
        </button>

        <div className="history-heading">
          Your conversations
        </div>

        <div className="history">

          {historyLoading && (
            <p className="history-status">Loading chats...</p>
          )}

          {!historyLoading && conversations.length === 0 && (
            <p className="history-status">No conversations yet</p>
          )}

          {conversations.map(chat => (
            <button
              key={chat.id}
              className={
                activeChat === chat.id
                  ? "history-item selected"
                  : "history-item"
              }
              onClick={() => setActiveChat(chat.id)}
            >
              <span>◷</span>
              <span className="history-title">
                {chat.title}
              </span>
              <span
  className="rename-chat"
  onClick={(e) => {
    e.stopPropagation();
    renameChat(chat);
  }}
  title="Rename"
>
  ✏️
</span>
              <span
  className="delete-chat"
  title="Delete conversation"
  onClick={(e) => {
    e.stopPropagation();
    deleteChat(chat);
  }}
>
  🗑
</span>
            </button>
          ))}

        </div>

        <div className="sidebar-bottom">

          <button
            className="theme-button"
            onClick={() =>
              setTheme(theme === "dark" ? "light" : "dark")
            }
          >
            <span>{theme === "dark" ? "☀" : "☾"}</span>
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>

          <div className="profile">
            <div className="profile-avatar">T</div>
            <div>
              <strong>Turnaround</strong>
              <small>Your AI companion</small>
            </div>
          </div>

        </div>
      </aside>

      {/* Main area */}
      <main className="main">

        <header className="topbar">
          <div>
            <span className="mobile-brand">✦ </span>
            <strong>Turnaround</strong>
            <span className="model-label">AI Assistant</span>
          </div>

          <button
            className="mobile-theme"
            onClick={() =>
              setTheme(theme === "dark" ? "light" : "dark")
            }
            aria-label="Toggle theme"
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
        </header>

        {/* Chat area */}
        <section className="chat-area">

          {!currentChat ? (
            <div className="welcome">

              <div className="welcome-icon">✦</div>

              <h1>Hey there! What's on your mind?</h1>

              <p>
                I'm Turnaround, your AI companion.
                Let's think, create and explore together.
              </p>

              <div className="suggestions">

                <button onClick={() =>
                  setMessage("Help me learn something new today")
                }>
                  <span>✧</span>
                  <strong>Learn something</strong>
                  <small>Explore a new topic</small>
                </button>

                <button onClick={() =>
                  setMessage("Give me creative project ideas")
                }>
                  <span>✎</span>
                  <strong>Get creative</strong>
                  <small>Discover new ideas</small>
                </button>

                <button onClick={() =>
                  setMessage("Help me solve a difficult problem")
                }>
                  <span>⌘</span>
                  <strong>Solve a problem</strong>
                  <small>Let's figure it out</small>
                </button>

                <button onClick={() =>
                  setMessage("Tell me something interesting")
                }>
                  <span>♡</span>
                  <strong>Just talk</strong>
                  <small>I'm here to chat</small>
                </button>

              </div>
            </div>
          ) : (
            <div className="messages">

              {currentChat.messages.map((chat, index) => (
                <div
                  className={`message-row ${chat.role}`}
                  key={index}
                >

                  {chat.role === "assistant" && (
                    <div className="assistant-avatar">✦</div>
                  )}
{chat.role === "user" && (
  <button
    className="copy-btn"
   onClick={() => {
  setMessage(chat.text);
  setEditingMessageIndex(index);
}}
  >
    ✏️ Edit
  </button>
)}
                  <div className={`message ${chat.role}`}>
                    <div className="message-label">
                      {chat.role === "user" ? "You" : "Turnaround"}
                    </div>
                    
<ReactMarkdown
  remarkPlugins={[remarkGfm]}
  components={{
    pre({ children }) {
      const code = children?.props?.children ?? "";

      return (
        <div className="code-block">
          <button
            className="copy-code-btn"
            onClick={() =>
              navigator.clipboard.writeText(
                String(code).replace(/\n$/, "")
              )
            }
            
          >
            {chat.time && (
  <small className="message-time">
    {chat.time}
  </small>
)}
            📋 Copy code
          </button>

          <pre>{children}</pre>
        </div>
      );
    }
  }}
>
  {chat.text}
</ReactMarkdown>
{chat.time && (
  <small className="message-time">
    {chat.time}
  </small>
)}
{chat.role === "assistant" && (
  <div>
    <button
      className="copy-btn"
      onClick={() => navigator.clipboard.writeText(chat.text)}
    >
      📋 Copy
    </button>

    <button
      className="copy-btn"
      onClick={() => regenerateResponse(index)}
      disabled={loading}
    >
      🔄 Regenerate
    </button>
  </div>
)}
</div>


                </div>
              ))}

              {loading && (
                <div className="message-row assistant">
                  <div className="assistant-avatar">✦</div>
                  <div className="typing">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />

            </div>
          )}

        </section>

        {/* Message composer */}
        <div className="composer-wrapper">

          <div className="input-area">
<button
  className={thinkingMode ? "thinking active" : "thinking"}
  onClick={() => setThinkingMode(!thinkingMode)}
>
  🧠 {thinkingMode ? "Thinking ON" : "Thinking OFF"}
</button>
            <textarea
              placeholder="Message Turnaround..."
              value={message}
              onChange={e => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
            />

            <div className="composer-bottom">

              <span className="composer-hint">
                ↵ Send · Shift + ↵ New line
              </span>

              {loading ? (
  <button
    className="send-button"
    onClick={stopGenerating}
    aria-label="Stop generating"
  >
    ■
  </button>
) : (
  <button
    className="send-button"
    onClick={sendMessage}
    disabled={!message.trim()}
    aria-label="Send message"
  >
    ↑
  </button>
)}

            </div>
          </div>

          <p className="disclaimer">
            Turnaround can make mistakes. Check important information.
          </p>

        </div>

      </main>
    </div>
  );
}

export default App;
