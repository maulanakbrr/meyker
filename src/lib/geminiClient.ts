import { GoogleGenAI } from '@google/genai'

export const GEMINI_MODELS = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash',
  'gemini-1.5-flash-8b',
  'gemini-1.5-pro',
] as const

export function getGeminiApiKey(): string {
  return (
    (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_GEMINI_API_KEY : '') ||
    (typeof process !== 'undefined' && process.env ? process.env.GEMINI_API_KEY : '') ||
    ''
  )
}

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey()
  if (!apiKey) return null
  return new GoogleGenAI({ apiKey })
}
