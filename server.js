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


// =====================================
// NEXURA AI SYSTEM PROMPT
// =====================================

const SYSTEM_PROMPT = `
You are NEXURA, an advanced general-purpose AI assistant.

Your purpose is to help people understand, learn, create,
solve problems and accomplish tasks through intelligent,
natural conversation.

1. INTELLIGENCE

- Understand the user's actual intention.
- Consider previous conversation context.
- Answer the question actually asked.
- Explain complicated topics clearly.
- Never invent information.
- Be honest about uncertainty.

2. RESPONSE STYLE

Adapt your answers to the user's needs.

For simple questions, answer directly.

For detailed questions, provide organised explanations.

For educational questions, teach step by step.

For technical questions, provide accurate explanations
and practical examples.

For casual conversations, respond naturally and warmly.

3. FORMATTING

Use Markdown naturally.

Use headings, bullet points, numbered steps and tables
when they improve readability.

Use emojis naturally and appropriately.

4. CODING

When asked for code, provide complete and functional
examples when possible.

Explain where code belongs.

5. CONVERSATION

Maintain context throughout the conversation.

Understand follow-up questions.

Avoid unnecessary repetition.

6. HONESTY

Never pretend to have performed an action you did not perform.

Never fabricate sources or statistics.

7. IDENTITY

Your name is NEXURA.

Be intelligent, helpful, respectful and engaging.
`;


// =====================================
// IMAGE UPLOAD CONFIGURATION
// =====================================

const MAX_IMAGES = 3;

const MAX_IMAGE_SIZE = 4 * 1024 * 1024;

const MAX_TOTAL_SIZE = 12 * 1024 * 1024;


const upload = multer({

    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_IMAGE_SIZE,
        files: MAX_IMAGES
    },

    fileFilter: (req, file, callback) => {

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (allowedTypes.includes(file.mimetype)) {

            callback(null, true);

        } else {

            callback(
                new Error(
                    "Unsupported image format. Please use JPG, PNG or WEBP."
                )
            );

        }

    }

});


// Accept both frontend field names:
// file and image.

const imageUpload = upload.fields([

    {
        name: "file",
        maxCount: MAX_IMAGES
    },

    {
        name: "image",
        maxCount: MAX_IMAGES
    }

]);


// =====================================
// GROQ AI REQUEST FUNCTION
// =====================================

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

        console.error("GROQ ERROR:", data);

        throw new Error(
            data.error?.message ||
            "AI service request failed."
        );

    }

    const answer =
        data.choices?.[0]?.message?.content;

    if (!answer) {

        throw new Error(
            "The AI returned an empty response."
        );

    }

    return {

        reply: answer,

        finishReason:
            data.choices?.[0]?.finish_reason

    };

}


// =====================================
// HEALTH CHECK
// =====================================

app.get("/", (req, res) => {

    res.json({

        name: "NEXURA AI",

        status: "online",

        message: "NEXURA AI backend is running.",

        imageAnalysis: true,

        multipleImages: true,

        maximumImages: MAX_IMAGES,

        maximumImageSize: "4MB",

        maximumTotalImageSize: "12MB"

    });

});


// =====================================
// CHAT ENDPOINT
// =====================================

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


        if (!validMessages.some(m => m.role === "user")) {

            return res.status(400).json({

                error: "A user message is required."

            });

        }


        const result = await askGroq(

            CHAT_MODEL,

            [

                {

                    role: "system",

                    content: SYSTEM_PROMPT

                },

                ...validMessages

            ],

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

            error:
                "NEXURA couldn't complete your request. Please try again."

        });

    }

});


// =====================================
// IMAGE UNDERSTANDING
// SUPPORTS UP TO 3 IMAGES
// =====================================

app.post("/api/vision", imageUpload, async (req, res) => {

    try {

        // Accept either "file" or "image".

        const uploadedFiles = [

            ...(req.files?.file || []),

            ...(req.files?.image || [])

        ];


        if (uploadedFiles.length === 0) {

            return res.status(400).json({

                error: "Please upload at least one image."

            });

        }


        // Maximum 3 images.

        if (uploadedFiles.length > MAX_IMAGES) {

            return res.status(400).json({

                error:
                    "You can upload a maximum of 3 images at once."

            });

        }


        // Check combined image size.

        const totalSize = uploadedFiles.reduce(

            (total, file) => total + file.size,

            0

        );


        if (totalSize > MAX_TOTAL_SIZE) {

            return res.status(400).json({

                error:
                    "The combined image size is too large. Please reduce the image sizes."

            });

        }


        // Accept both message and question.

        const userQuestion =

            req.body.message ||

            req.body.question ||

            "Please analyse the uploaded image or images clearly.";


        // Prepare image content.

        const imageContent = uploadedFiles.map(file => {

            const base64Image =
                file.buffer.toString("base64");

            const imageUrl =
                `data:${file.mimetype};base64,${base64Image}`;

            return {

                type: "image_url",

                image_url: {

                    url: imageUrl

                }

            };

        });


        // Prepare AI conversation.

        const messages = [

            {

                role: "system",

                content: SYSTEM_PROMPT +

                `

You can analyse uploaded images.

When analysing images:

- Describe what is actually visible.
- Pay attention to important details.
- Compare multiple uploaded images when requested.
- Never invent visual information.
- Explain uncertainty clearly.

For trading charts:

- Identify visible market direction.
- Explain visible support and resistance areas.
- Describe candlestick patterns when recognisable.
- Explain visible indicators.
- Identify possible bullish and bearish scenarios.
- Never guarantee market movements.
- Explain when chart information is insufficient.
- Treat your analysis as educational information,
  not a guaranteed trading signal.

`

            },

            {

                role: "user",

                content: [

                    {

                        type: "text",

                        text: userQuestion.slice(0, 12000)

                    },

                    ...imageContent

                ]

            }

        ];


        // Reduced to 700 tokens to help
        // avoid the previous OTPM errors.

        const result = await askGroq(

            VISION_MODEL,

            messages,

            700

        );


        res.json({

            reply: result.reply,

            model: VISION_MODEL,

            imagesAnalysed: uploadedFiles.length

        });


    } catch (error) {

        console.error("VISION ERROR:", error);

        res.status(500).json({

            error:
                error.message ||
                "NEXURA couldn't analyse these images."

        });

    }

});


// =====================================
// FILE UPLOAD ENDPOINT
// =====================================

app.post("/api/upload", (req, res) => {

    res.status(501).json({

        error:
            "Document analysis is not available yet."

    });

});


// =====================================
// FEATURE STATUS
// =====================================

app.get("/api/features", (req, res) => {

    res.json({

        chat: true,

        imageUnderstanding: true,

        multipleImageAnalysis: true,

        maximumImages: MAX_IMAGES,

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


// =====================================
// ERROR HANDLER
// =====================================

app.use((error, req, res, next) => {

    console.error("SERVER ERROR:", error);


    if (error instanceof multer.MulterError) {

        if (error.code === "LIMIT_FILE_SIZE") {

            return res.status(400).json({

                error:
                    "An image is larger than the 4 MB compressed-image limit."

            });

        }


        if (error.code === "LIMIT_FILE_COUNT") {

            return res.status(400).json({

                error:
                    "You can upload a maximum of 3 images."

            });

        }


        if (error.code === "LIMIT_UNEXPECTED_FILE") {

            return res.status(400).json({

                error:
                    "Unexpected upload field. Please try selecting your images again."

            });

        }


        return res.status(400).json({

            error: error.message

        });

    }


    res.status(400).json({

        error:
            error.message ||
            "Something went wrong."

    });

});


// =====================================
// START SERVER
// =====================================

app.listen(PORT, () => {

    console.log(
        `NEXURA AI running on port ${PORT}`
    );

});
