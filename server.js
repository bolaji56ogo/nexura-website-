const express = require("express");
const cors = require("cors");
const multer = require("multer");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

// Health check
app.get("/", (req, res) => {
    res.json({
        name: "NEXURA AI",
        status: "online",
        version: "1.0.0"
    });
});

// AI Chat
app.post("/api/chat", async (req, res) => {
    try {
        const apiKey = process.env.GROQ_API_KEY;

        if (!apiKey) {
            return res.status(503).json({
                error: "AI service is not configured."
            });
        }

        const { messages, memory } = req.body;

        if (!Array.isArray(messages) || !messages.length) {
            return res.status(400).json({
                error: "Please provide a message."
            });
        }

        const systemPrompt = `
You are NEXURA, an intelligent AI assistant.
Help users with learning, writing, coding,
research, creativity and problem solving.
Be accurate, friendly and clear.

User memory:
${Array.isArray(memory) ? memory.join("\n") : ""}
`;

        const response = await fetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: "openai/gpt-oss-20b",
                    messages: [
                        { role: "system", content: systemPrompt },
                        ...messages.slice(-20)
                    ],
                    max_completion_tokens: 1500
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            return res.status(502).json({
                error: "AI service temporarily unavailable."
            });
        }

        res.json({
            reply: data.choices[0].message.content
        });

    } catch (error) {
        res.status(500).json({
            error: "NEXURA encountered an error."
        });
    }
});

// Image and document upload endpoint
app.post("/api/upload", upload.single("file"), (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            error: "No file uploaded."
        });
    }

    res.json({
        message: "File received successfully.",
        filename: req.file.originalname,
        type: req.file.mimetype,
        size: req.file.size
    });
});

// Feature status
app.get("/api/features", (req, res) => {
    res.json({
        chat: true,
        memory: true,
        imageUpload: true,
        imageUnderstanding: "Coming soon",
        imageGeneration: "Coming soon",
        videoGeneration: "Coming soon",
        videoUnderstanding: "Coming soon",
        voice: "Coming soon",
        documentAnalysis: "Coming soon"
    });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`NEXURA AI running on port ${PORT}`);
});
