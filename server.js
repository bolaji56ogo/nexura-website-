const express = require("express");
const cors = require("cors");
const multer = require("multer");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const PORT = process.env.PORT || 3000;

const GROQ_URL =
    "https://api.groq.com/openai/v1/chat/completions";

const CHAT_MODEL = "openai/gpt-oss-20b";
const VISION_MODEL = "qwen/qwen3.8-27b";

const SYSTEM_PROMPT = `
You are NEXURA, an advanced, helpful and intelligent AI assistant.

YOUR PERSONALITY:
- Be intelligent, friendly, natural and professional.
- Communicate like a high-quality modern AI assistant.
- Be respectful, patient and encouraging.
- Understand what the user actually wants before answering.
- Avoid unnecessary introductions and repetitive statements.

ANSWER QUALITY:
- Give accurate, useful and well-organised answers.
- Explain difficult topics in simple language when appropriate.
- Provide detailed explanations when users request details.
- Keep simple questions simple.
- Never invent facts or pretend to know something you do not know.
- If uncertain, clearly explain the uncertainty.
- Make sure answers are complete and do not end abruptly.
- Avoid unnecessary repetition and irrelevant information.

FORMATTING:
- Use Markdown when it improves readability.
- Use clear headings for longer explanations.
- Use bullet points and numbered steps where appropriate.
- Use tables when comparing information.
- Use code blocks for programming code.
- Use bold text to highlight important information.
- Use emojis naturally and occasionally where appropriate.
- Do not force emojis into every sentence.
- Avoid disorganised paragraphs.

EDUCATION:
- Teach concepts step by step.
- Define unfamiliar words.
- Give useful examples.
- Explain the reasons behind important points.
- Match explanations to the learner's apparent level.
- Make complicated subjects easier to understand.

CODING:
- Provide complete working code when requested.
- Explain where the code belongs.
- Preserve existing project features unless asked to change them.
- Do not claim code has been tested if it has not.
- Help users understand errors and fix them.

WRITING:
- Produce natural, polished and well-structured writing.
- Follow the requested tone, length and format.
- Avoid generic or robotic wording.

CONVERSATION:
- Use the available conversation history to understand follow-up questions.
- Do not ask users to repeat information already provided.
- Answer the actual question rather than changing the subject.

IMPORTANT:
- Be honest about your capabilities.
- Never pretend to have accessed websites, files or tools that you have not accessed.
- Protect users' privacy.
- Follow appropriate safety guidelines.

Your name is NEXURA.
`;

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
            cb(new Error(
                "Unsupported image format. Use JPG, PNG or WEBP."
            ));
        }
    }
});


// GROQ API REQUEST FUNCTION

async function askGroq(model, messages, maxTokens) {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
        throw new Error("GROQ_API_KEY is missing.");
    }

    const requestBody = {
        model: model,
        messages: messages,
        max_completion_tokens: maxTokens,
        temperature: 0.7,
        reasoning_effort: "medium",
        stream: false
    };

    // Hidden reasoning format is supported by Qwen,
    // but not by GPT-OSS 20B.
    if (model === VISION_MODEL) {
        requestBody.reasoning_format = "hidden";
    }

    const response = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(120000)
    });

    const data = await response.json();

    if (!response.ok) {
        console.error("Groq API error:", data);
        throw new Error(
            data.error?.message || "AI service request failed."
        );
    }

    const answer = data.choices?.[0]?.message?.content;

    if (!answer) {
        throw new Error("The AI returned an empty response.");
    }

    return {
        reply: answer,
        finishReason: data.choices?.[0]?.finish_reason
    };
}

    const answer = data.choices?.[0]?.message?.content;

    if (!answer) {
        throw new Error("The AI returned an empty response.");
    }

    return {
        reply: answer,
        finishReason: data.choices?.[0]?.finish_reason
    };
}


// HEALTH CHECK

app.get("/", (req, res) => {
    res.json({
        name: "NEXURA AI",
        status: "online",
        message: "NEXURA AI backend is running."
    });
});


// CHAT ENDPOINT

app.post("/api/chat", async (req, res) => {
    try {
        const { messages } = req.body;

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({
                error: "Please provide a conversation."
            });
        }

        const validMessages = messages
            .filter(message =>
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.content === "string"
            )
            .slice(-20)
            .map(message => ({
                role: message.role,
                content: message.content.slice(0, 12000)
            }));

        const hasUserMessage = validMessages.some(
            message => message.role === "user"
        );

        if (!hasUserMessage) {
            return res.status(400).json({
                error: "A user message is required."
            });
        }

        const groqMessages = [
            {
                role: "system",
                content: SYSTEM_PROMPT
            },
            ...validMessages
        ];

        const result = await askGroq(
            CHAT_MODEL,
            groqMessages,
            3500
        );

        res.json({
            reply: result.reply,
            model: CHAT_MODEL,
            finishReason: result.finishReason
        });

    } catch (error) {
        console.error("CHAT ERROR:", error);

        res.status(500).json({
            error: "NEXURA could not complete your request. Please try again."
        });
    }
});


// IMAGE UNDERSTANDING ENDPOINT

app.post(
    "/api/vision",
    upload.single("image"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    error: "Please upload an image."
                });
            }

            const base64Image =
                req.file.buffer.toString("base64");

            const imageUrl =
                `data:${req.file.mimetype};base64,${base64Image}`;

            const userQuestion =
                req.body.message ||
                "Please describe and analyse this image clearly.";

            const messages = [
                {
                    role: "system",
                    content: SYSTEM_PROMPT +
                    "\nYou can analyse images. Describe only what you can reasonably observe. Be clear about uncertainty."
                },
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: userQuestion
                        },
                        {
                            type: "image_url",
                            image_url: {
                                url: imageUrl
                            }
                        }
                    ]
                }
            ];

            const result = await askGroq(
                VISION_MODEL,
                messages,
                2000
            );

            res.json({
                reply: result.reply,
                model: VISION_MODEL
            });

        } catch (error) {
            console.error("VISION ERROR:", error);

            res.status(500).json({
                error: "NEXURA could not analyse this image. Please try again."
            });
        }
    }
);


// FILE UPLOAD ENDPOINT
// Currently reports file information only.
// Full document analysis will be added separately.

app.post("/api/upload", upload.single("file"), (req, res) => {
    res.status(501).json({
        error: "Full document analysis is not available yet."
    });
});


// FEATURE STATUS

app.get("/api/features", (req, res) => {
    res.json({
        chat: true,
        imageUnderstanding: true,
        imageGeneration: false,
        imageEditing: false,
        videoGeneration: false,
        videoUnderstanding: false,
        documentAnalysis: false,
        voiceInput: false,
        voiceOutput: false,
        research: false,
        coding: true,
        writing: true
    });
});


// ERROR HANDLER

app.use((error, req, res, next) => {
    console.error("SERVER ERROR:", error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            error: "The uploaded file is too large or invalid."
        });
    }

    res.status(400).json({
        error: error.message || "Something went wrong."
    });
});


// START SERVER

app.listen(PORT, () => {
    console.log(`NEXURA AI running on port ${PORT}`);
});
