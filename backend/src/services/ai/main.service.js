import { ChatGroq } from "@langchain/groq"
import { env } from "../../config/env.js"
import {ChatCohere}  from "@langchain/cohere"

// const model = new ChatGroq({
//     model : "openai/gpt-oss-120b",
//     apiKey : env.GROQ_API_KEY
// })

const model = new ChatCohere({
    model: "command-a-plus-05-2026",
    apikey : env.COHERE_API_KEY
})

export default model;