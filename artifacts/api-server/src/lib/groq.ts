import OpenAI from "openai";

if (!process.env.GROQ_API_KEY) {
  throw new Error("GROQ_API_KEY must be set.");
}

export const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

export const AVAILABLE_MODELS = [
  {
    id: "llama-3.3-70b-versatile",
    name: "Llama 3.3 70B",
    description: "Most capable — best for complex tasks",
  },
  {
    id: "llama-3.1-8b-instant",
    name: "Llama 3.1 8B",
    description: "Fast and efficient for everyday tasks",
  },
  {
    id: "llama3-groq-70b-8192-tool-use-preview",
    name: "Llama 3 70B (Tools)",
    description: "Optimised for function calling",
  },
  {
    id: "gemma2-9b-it",
    name: "Gemma 2 9B",
    description: "Google's efficient instruction-tuned model",
  },
  {
    id: "mixtral-8x7b-32768",
    name: "Mixtral 8x7B",
    description: "Mixture-of-experts, long context window",
  },
];

export const DEFAULT_MODEL = "llama-3.3-70b-versatile";
