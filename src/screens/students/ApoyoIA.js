// C:\Users\otoni\TutorPal(Parte2)\src\screens\students\ApoyoIA.js
import React from 'react';
import GemiUdemi from '../ai/GemiUdemi'; // Importamos tu componente de IA estrella de la carpeta ai

const ApoyoIA = ({ navigation }) => {
    // Reutilizamos el componente completo que ya tiene historial en Supabase,
    // multichat, carga de imágenes con Gemini 1.5 Flash y la columna 'rol' corregida.
    return (
        <GemiUdemi navigation={navigation} />
    );
};

export default ApoyoIA;