
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const Chat = require("./models/Chat");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// -----------------------------
// MONGODB CONNECTION
// -----------------------------

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected Successfully!"))
  .catch(error => console.log("MongoDB Error:", error.message));

// -----------------------------
// GET ALL CONVERSATIONS
// -----------------------------

app.get("/api/chats", async (req, res) => {
  try {
    const chats = await Chat.find().sort({ updatedAt: -1 });
    res.json(chats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// -----------------------------
// GET ONE CONVERSATION
// -----------------------------

app.get("/api/chats/:id", async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id);

    if (!chat) {
      return res.status(404).json({ error: "Chat not found" });
    }

    res.json(chat);
  } catch (error) {
    res.status(400).json({ error: "Invalid chat ID" });
  }
});

// -----------------------------
// SEND MESSAGE TO QWEN AI
// -----------------------------

app.post("/api/chat", async (req, res) => {
  try {
    const { messages, chatId, thinkingMode } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Messages are required"
      });
    }

    const response = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "qwen2.5:1.5b",
        messages: [
          {
            role: "system",
            content: `You are Turnaround, a friendly AI companion.

Be warm, intelligent, supportive and conversational.
Explain complex topics clearly.
Help with coding, studying, creativity and everyday life.
Never judge users or pretend to be human.

${thinkingMode
  ? "Use a deliberate problem-solving approach. Check your answer and explain important steps. Do not reveal private internal reasoning."
  : "Answer naturally, directly and conversationally."}`
          },
          ...messages
        ],
        stream: false
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Ollama request failed");
    }

    const reply = data.message.content;

    let chat;

    if (chatId) {
      chat = await Chat.findByIdAndUpdate(
        chatId,
        {
          messages: [
            ...messages,
            { role: "assistant", content: reply }
          ]
        },
        { new: true }
      );

      if (!chat) {
        return res.status(404).json({ error: "Chat not found" });
      }
    } else {
      chat = await Chat.create({
        title: messages[0].content.slice(0, 30),
        messages: [
          ...messages,
          { role: "assistant", content: reply }
        ]
      });
    }

    res.json({
      reply,
      chatId: chat._id
    });

  } catch (error) {
    console.error("Chat Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// -----------------------------
// DELETE CONVERSATION
// -----------------------------

app.delete("/api/chats/:id", async (req, res) => {
  try {
    const chat = await Chat.findByIdAndDelete(req.params.id);

    if (!chat) {
      return res.status(404).json({ error: "Chat not found" });
    }

    res.json({
      message: "Chat deleted successfully"
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// -----------------------------
// RENAME CONVERSATION
// -----------------------------

app.patch("/api/chats/:id", async (req, res) => {
  try {
    const title = req.body.title;

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        error: "A valid title is required"
      });
    }

    const chat = await Chat.findByIdAndUpdate(
      req.params.id,
      { title: title.trim() },
      { new: true }
    );

    if (!chat) {
      return res.status(404).json({
        error: "Chat not found"
      });
    }

    res.json({
      message: "Chat renamed successfully",
      title: chat.title
    });

  } catch (error) {
    console.error("Rename Error:", error);

    res.status(400).json({
      error: error.message
    });
  }
});

// -----------------------------
// UNKNOWN ROUTES
// -----------------------------

app.use((req, res) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// -----------------------------
// START SERVER
// -----------------------------

app.listen(PORT, () => {
  console.log(`Turnaround backend running on port ${PORT}`);
});
