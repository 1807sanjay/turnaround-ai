
const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true
    },

    messages: [
      {
        role: {
          type: String,
          enum: ["user", "assistant"],
          required: true
        },

        content: {
          type: String,
          required: true
        }
      }
    ]
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Chat", chatSchema);
