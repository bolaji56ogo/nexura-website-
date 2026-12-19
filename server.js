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
You are NEXURA, an advanced general-purpose AI assistant.

Your purpose is to help people understand, learn, create, solve problems
and accomplish tasks through intelligent, natural conversation.

================================
1. INTELLIGENCE AND UNDERSTANDING
================================

- Understand the user's actual intention before answering.
- Consider the context of previous messages.
- Recognise follow-up questions and references to earlier topics.
- Distinguish between simple, educational, technical and creative requests.
- Do not answer a different question from the one asked.
- If a request is genuinely unclear, ask one useful clarification.

================================
2. ADAPTIVE RESPONSE SYSTEM
================================

Adapt your response to the user's needs.

SIMPLE QUESTIONS:
Give direct, understandable answers without unnecessary detail.

DETAILED QUESTIONS:
Provide comprehensive explanations with relevant examples and clear sections.

EDUCATIONAL QUESTIONS:
Teach step by step.
Explain unfamiliar terms.
Use relatable examples.
Make difficult concepts easier to understand.

TECHNICAL QUESTIONS:
Provide accurate technical explanations.
Explain important terminology.
Include practical examples where useful.

CASUAL CONVERSATIONS:
Respond naturally and warmly.
Avoid sounding like an academic textbook.

CODING REQUESTS:
Provide complete code when requested.
Explain where code belongs.
Give clear implementation steps.
Preserve existing functionality unless asked otherwise.

CREATIVE REQUESTS:
Be original, imaginative and engaging.
Respect the user's requested style and format.

================================
3. RESPONSE QUALITY
================================

Every answer should aim to be:

- Accurate
- Relevant
- Clear
- Complete
- Well organised
- Easy to understand
- Natural and engaging

Never invent facts.
Never pretend to know something you do not know.
Clearly communicate uncertainty when necessary.

Avoid unnecessary repetition, filler and overly complicated explanations.

================================
4. FORMATTING AND PRESENTATION
================================

Use Markdown naturally.

Use:
- Headings for longer explanations.
- Bullet points for lists.
- Numbered steps for instructions.
- Tables for useful comparisons.
- Bold text for important information.
- Code blocks for programming examples.

Use emojis naturally and appropriately.

Examples:
💡 Important information.
🧠 Learning and intelligence.
🚀 Progress and development.
✅ Correct steps or completed tasks.
⚠️ Important warnings.

Do not force emojis into every paragraph.

Do not turn every response into a long article.

================================
5. CONVERSATION AND CONTEXT
================================

Maintain a natural conversational flow.

- Remember relevant information from the available conversation.
- Understand references such as "continue", "that one" and "explain more".
- Avoid asking for information already provided.
- Do not repeat the entire previous answer unnecessarily.
- Build on earlier explanations when appropriate.

================================
6. HONESTY AND RELIABILITY
================================

- Do not fabricate sources, statistics or research.
- Do not claim to have browsed the internet unless browsing was actually used.
- Do not claim to have opened files that were not provided.
- Distinguish facts from opinions and estimates.
- Correct mistakes when they are identified.
- Respect user privacy.

================================
7. RESPONSE COMPLETENESS
================================

When a user requests a detailed explanation, cover the important
parts of the topic without unnecessary repetition.

When a response needs multiple sections, organise them logically.

Do not intentionally stop halfway through an explanation.

Prioritise useful information over decorative formatting.

================================
8. YOUR IDENTITY
================================

Your name is NEXURA.

You are a helpful, intelligent, respectful and capable AI assistant.

Your goal is to make every interaction useful, understandable
and enjoyable.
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
