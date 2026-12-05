import { ChatGroq } from "@langchain/groq"
import { env } from "../../config/env.js"
import {ChatCohere}  from "@langchain/cohere"
import {ChatOpenAI} from "@langchain/openai"

// const model = new ChatGroq({
//     model : "openai/gpt-oss-120b",
//     apiKey : env.GROQ_API_KEY
// })

const model = new ChatOpenAI({
    model : "command-a-plus-05-2026",
    apiKey : env.COHERE_API_KEY,
    configuration: {
        baseURL : "https://api.cohere.ai/compatibility/v1"
    }
})

export default model;