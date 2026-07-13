import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const supabaseUrl = 'https://cmgxsxuyftaeoggnmvst.supabase.co';
// REEMPLAZA ESTA POR LA QUE EMPIEZA CON eyJ...
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNtZ3hzeHV5ZnRhZW9nZ25tdnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg3MDcwMDksImV4cCI6MjA5NDI4MzAwOX0.OgOWwxugA44-HNmjyyM9SVgsqlIYpr4jCAasDVTNDN4'; 

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/* 
   - Este archivo exporta la instancia 'supabase'. 
   - La usaremos en LoginScreen, RegisterScreen y ProfileScreen.
   -  Funciona gracias a que tenemos instalada la dependencia 
      "@supabase/supabase-js" en nuestro package.json
*/