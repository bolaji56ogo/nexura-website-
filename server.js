const express = require("express");
const cors = require("cors");
const multer = require("multer");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Unsupported image format."));
        }
    }
});

const GROQ_URL =
"https://api.groq.com/openai/v1/chat/completions";

const CHAT_MODEL = "openai/gpt-oss-20b";
const VISION_MODEL = "qwen/qwen3.8-27b";

const SYSTEM_PROMPT = `
You are NEXURA, an intelligent AI assistant.

Help users with:
- Learning
- Writing
- Coding
- Research
- Creativity
- Problem solving

Be accurate, friendly and clear.
`;

// HEALTH CHECK

app.get("/", (req, res) => {
    res.json({
        name: "NEXURA AI",
        status: "online",
        version: "2.0.0"
    });
});

// TEXT CHAT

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
${SYSTEM_PROMPT}

User memory:
${Array.isArray(memory) ? memory.join("\n") : ""}
`;

        const response = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: CHAT_MODEL,
                messages: [
                    {
                        role: "system",
                        content: systemPrompt
                    },
                    ...messages.slice(-20)
                ],
                max_completion_tokens: 1500
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Groq chat error:", data);

            return res.status(502).json({
                error: "AI service temporarily unavailable."
            });
        }

        res.json({
            reply: data.choices[0].message.content
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "NEXURA encountered an error."
        });
    }
});

// IMAGE UNDERSTANDING

app.post(
    "/api/vision",
    upload.single("file"),
    async (req, res) => {

    try {
        const apiKey = process.env.GROQ_API_KEY;

        if (!apiKey) {
            return res.status(503).json({
                error: "AI service is not configured."
            });
        }

        if (!req.file) {
            return res.status(400).json({
                error: "Please upload an image."
            });
        }

        const question =
            req.body.question || "Describe this image.";

        const base64Image =
            req.file.buffer.toString("base64");

        const imageUrl =
            `data:${req.file.mimetype};base64,${base64Image}`;

        const response = await fetch(GROQ_URL, {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },

            body: JSON.stringify({
                model: VISION_MODEL,

                messages: [
                    {
                        role: "system",
                        content: SYSTEM_PROMPT
                    },
                    {
                        role: "user",
                        content: [
                            {
                                type: "text",
                                text: question
                            },
                            {
                                type: "image_url",
                                image_url: {
                                    url: imageUrl
                                }
                            }
                        ]
                    }
                ],

                max_completion_tokens: 1500
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Vision error:", data);

            return res.status(502).json({
                error: "Image analysis failed."
            });
        }

        res.json({
            success: true,
            reply: data.choices[0].message.content
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "NEXURA could not analyse this image."
        });
    }
});

// GENERAL FILE UPLOAD

app.post(
    "/api/upload",
    upload.single("file"),
    (req, res) => {

    if (!req.file) {
        return res.status(400).json({
            error: "No file uploaded."
        });
    }

    res.json({
        success: true,
        filename: req.file.originalname,
        type: req.file.mimetype,
        size: req.file.size
    });
});

// FUTURE GENERATION AND VIDEO MODULES

app.post("/api/image/generate", (req, res) => {
    res.status(501).json({
        error: "Image generation provider not connected yet."
    });
});

app.post("/api/video/understand", (req, res) => {
    res.status(501).json({
        error: "Video understanding provider not connected yet."
    });
});

app.post("/api/video/generate", (req, res) => {
    res.status(501).json({
        error: "Video generation provider not connected yet."
    });
});

// FEATURE STATUS

app.get("/api/features", (req, res) => {
    res.json({
        chat: true,
        imageUnderstanding: true,
        imageUpload: true,
        imageGeneration: false,
        videoUnderstanding: false,
        videoGeneration: false,
        documentAnalysis: false,
        voice: false
    });
});

// ERROR HANDLER

app.use((error, req, res, next) => {
    console.error(error);

    res.status(400).json({
        error: error.message || "Request failed."
    });
});

// START SERVER

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(
        `NEXURA AI running on port ${PORT}`
    );
});
