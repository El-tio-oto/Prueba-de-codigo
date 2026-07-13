import { GoogleGenerativeAI } from "@google/generative-ai";

// 1. Tu API Key de Google (Generala en aistudio.google.com)
const API_KEY = "TU_API_KEY_DE_GEMINI_AQUI";
const genAI = new GoogleGenerativeAI(API_KEY);

export const GemiUdemi = {
  /**
   * Función para chatear con el tutor IA de Udemi
   * @param {string} prompt - La pregunta del alumno
   */
  askTutor: async (prompt) => {
    try {
      // Usamos el modelo flash que es el más rápido para apps móviles
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

      // CONFIGURACIÓN BESTIAL: Le damos personalidad al bot
      const chat = model.startChat({
        history: [
          {
            role: "user",
            parts: [{ text: "Hola, ¿quién eres?" }],
          },
          {
            role: "model",
            parts: [{ text: "Hola, soy GemiUdemi, tu tutor virtual de la Universidad Don Bosco. Mi misión es ayudarte con tus dudas académicas, explicarte temas complejos de ingeniería y apoyarte en tu camino al éxito en la UDB. ¿En qué materia te puedo ayudar hoy, pa?" }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 500,
        },
      });

      const result = await chat.sendMessage(prompt);
      const response = await result.response;
      return response.text();
    } catch (error) {
      console.error("Error en GemiUdemi:", error);
      return "Híjole pa, tuve un pequeño corto circuito. ¿Me repetís la pregunta?";
    }
  }
};