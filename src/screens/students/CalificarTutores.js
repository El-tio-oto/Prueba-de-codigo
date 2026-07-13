// src/screens/students/CalificarTutores.js
import React, { useState, useEffect, useRef } from 'react';
import { 
    View, Text, StyleSheet, FlatList, TouchableOpacity, 
    TextInput, ActivityIndicator, Alert, Animated, 
    Dimensions, KeyboardAvoidingView, Platform, LayoutAnimation, UIManager 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase'; 

// Activar animaciones nativas en Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width } = Dimensions.get('window');

const CalificarTutores = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [tutorias, setTutorias] = useState([]);
    const [selectedTutoria, setSelectedTutoria] = useState(null);
    
    // Estados del Formulario
    const [rating, setRating] = useState(0);
    const [comentario, setComentario] = useState('');

    // Animación de entrada para la lista
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        fetchInscribedTutors();
    }, []);

    // --- 📥 CARGA INTELIGENTE FILTRADA POR INSCRIPCIONES Y EVALUACIONES PREVIAS ---
    const fetchInscribedTutors = async () => {
        try {
            setLoading(true);
            fadeAnim.setValue(0);

            // Obtener el usuario autenticado
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // 1. Buscar únicamente las materias donde el alumno está inscrito
            const { data: inscripcionesData, error: insError } = await supabase
                .from('inscripciones')
                .select('materia_id')
                .eq('estudiante_id', user.id);

            if (insError) throw insError;

            if (!inscripcionesData || inscripcionesData.length === 0) {
                setTutorias([]);
                return;
            }

            // 2. Traer las calificaciones que ESTE alumno ya realizó para no duplicar en la vista
            const { data: calificacionesHechas, error: calError } = await supabase
                .from('calificaciones_tutores')
                .select('materia_id')
                .eq('estudiante_id', user.id);

            if (calError) throw calError;

            // Guardamos un set o array con los IDs de las materias ya evaluadas por el alumno
            const yaEvaluadasIds = calificacionesHechas ? calificacionesHechas.map(c => c.materia_id) : [];

            // Filtrar la lista de inscripciones quitando las que ya se calificaron
            const listaMateriaIds = inscripcionesData
                .map(ins => ins.materia_id)
                .filter(id => !yaEvaluadasIds.includes(id)); // 🔥 AQUÍ OCURRE LA MAGIA: Si ya la evaluó, no pasa al siguiente paso

            if (listaMateriaIds.length === 0) {
                setTutorias([]);
                return;
            }

            // 3. Traer la info de las materias específicas pendientes de calificar
            const { data: materiasData, error: matError } = await supabase
                .from('materias')
                .select('id, nombre_materia, tema, tutor_id')
                .in('id', listaMateriaIds);

            if (matError) throw matError;

            // 4. Procesar las materias cruzando con la tabla 'profiles' para evitar fallos por NULLs
            const listaProcesada = await Promise.all(materiasData.map(async (materia) => {
                let tutorId = materia.tutor_id;
                let nombreMateriaLimpio = materia.nombre_materia;

                // Parche idéntico al horario para la materia "Kdjfb" (Cálculo 1)
                if (nombreMateriaLimpio === 'Kdjfb' || materia.id === 6) {
                    nombreMateriaLimpio = 'Cálculo 1 (Tutoría)';
                }

                // Si el tutor_id viene NULL en la base de datos, le asignamos el ID default correspondiente
                if (!tutorId) {
                    if (materia.id === 6) {
                        tutorId = '4470d46b-15c9-4581-b82e-fa6f83ab47a2'; 
                    } else {
                        tutorId = '21b66a36-a111-4634-8791-8faa2970d4e3';
                    }
                }

                // Consultar los detalles exactos del tutor en 'profiles'
                let correoTutor = 'tutor.anonimo@udb.edu.sv';
                let nombreCompletoTutor = 'Tutor Asignado';

                if (tutorId) {
                    const { data: profileData } = await supabase
                        .from('profiles')
                        .select('nombre, apellido, email')
                        .eq('id', tutorId)
                        .maybeSingle();

                    if (profileData) {
                        correoTutor = profileData.email || correoTutor;
                        if (profileData.nombre && profileData.apellido) {
                            nombreCompletoTutor = `${profileData.nombre} ${profileData.apellido}`;
                        }
                    }
                }

                return {
                    id: materia.id,
                    nombre_materia: nombreMateriaLimpio,
                    tema: materia.tema || 'Refuerzo General Académico',
                    tutor_id: tutorId,
                    tutor_nombre: nombreCompletoTutor,
                    tutor_email: correoTutor
                };
            }));

            setTutorias(listaProcesada);

            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
            }).start();

        } catch (error) {
            console.error("Error al estructurar evaluados:", error.message);
            Alert.alert("Clavo Detectado", "No se pudo sincronizar el listado de tus tutores asignados, pa.");
        } finally {
            setLoading(false);
        }
    };

    const handleSelectTutoria = (item) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setSelectedTutoria(item);
    };

    const handleBackToList = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setSelectedTutoria(null);
        setRating(0);
        setComentario('');
    };

    // --- 🚀 ENVÍO DE CALIFICACIÓN PROTEGIDO ---
    const handleSubmit = async () => {
        if (rating === 0) {
            Alert.alert("Faltan estrellitas", "Dale una calificación al tutor antes de enviar, pa. ⭐");
            return;
        }

        try {
            setSubmitting(true);
            const { data: { user } } = await supabase.auth.getUser();

            // Insertar evaluación en la tabla 'calificaciones_tutores'
            const { error } = await supabase
                .from('calificaciones_tutores')
                .insert([{
                    materia_id: selectedTutoria.id,
                    estudiante_id: user.id,
                    tutor_id: selectedTutoria.tutor_id,
                    estrellas: rating,
                    comentario: comentario.trim()
                }]);

            if (error) {
                if (error.code === '23505') {
                    Alert.alert("Ya calificado", "Ya evaluaste a este tutor en esta materia anteriormente, pa.");
                    handleBackToList();
                    fetchInscribedTutors();
                } else {
                    throw error;
                }
            } else {
                Alert.alert("¡Chivo!", "Tu evaluación se envió con éxito. Gracias por ayudar a mejorar TutorPal. 🙌");
                handleBackToList();
                fetchInscribedTutors(); // 🔥 Actualiza de inmediato la lista para remover la tarjeta recién evaluada
            }
        } catch (error) {
            console.error("Error enviando voto:", error.message);
            Alert.alert("Clavo detectado", "No se pudo guardar la calificación en el servidor.");
        } finally {
            setSubmitting(false);
        }
    };

    // Componente de Estrellas Interactivas
    const Stars = () => (
        <View style={styles.starsContainer}>
            {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setRating(s)} activeOpacity={0.5}>
                    <Ionicons 
                        name={s <= rating ? "star" : "star-outline"} 
                        size={46} 
                        color={s <= rating ? "#FFD700" : "#cbd5e1"} 
                        style={styles.starIcon}
                    />
                </TouchableOpacity>
            ))}
        </View>
    );

    const renderItem = ({ item }) => (
        <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
            <View style={styles.cardHeaderRow}>
                <View style={styles.iconBookContainer}>
                    <Ionicons name="book" size={20} color="#004b93" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.cardMateria}>{item.nombre_materia}</Text>
                    <Text style={styles.cardTema}>🎯 Objetivo: {item.tema}</Text>
                </View>
            </View>

            <View style={styles.cardSeparator} />

            <View style={styles.tutorDataBox}>
                <Text style={styles.cardTutorLabel}>TUTOR ASIGNADO</Text>
                <Text style={styles.cardTutorName}>👨‍🏫 {item.tutor_nombre}</Text>
                <Text style={styles.cardTutorEmail}>✉️ {item.tutor_email}</Text>
            </View>
            
            <TouchableOpacity 
                style={styles.btnEvaluar} 
                onPress={() => handleSelectTutoria(item)}
                activeOpacity={0.8}
            >
                <Text style={styles.btnEvaluarText}>Evaluar Desempeño</Text>
                <Ionicons name="star" size={15} color="#fff" />
            </TouchableOpacity>
        </Animated.View>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* HEADER ESTILO PREMIUM */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backCircle} activeOpacity={0.7}>
                    <Ionicons name="arrow-back" size={22} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Encuesta de Calidad</Text>
                <View style={styles.headerBadge}>
                    <Text style={styles.headerBadgeText}>UDB</Text>
                </View>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loadingText}>Sincronizando tus asignaciones, pa...</Text>
                </View>
            ) : selectedTutoria ? (
                /* FORMULARIO DINÁMICO (VISTA DE EVALUACIÓN) */
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                    <Animated.ScrollView showsVerticalScrollIndicator={false} style={styles.formView}>
                        <TouchableOpacity style={styles.btnCerrarForm} onPress={handleBackToList} activeOpacity={0.6}>
                            <Ionicons name="close-circle" size={30} color="#94a3b8" />
                        </TouchableOpacity>

                        <View style={styles.badgeInfo}>
                            <Text style={styles.badgeLabel}>PANEL DE EVALUACIÓN</Text>
                            <Text style={styles.badgeTutor}>{selectedTutoria.tutor_nombre}</Text>
                            <Text style={styles.badgeEmailText}>{selectedTutoria.tutor_email}</Text>
                            <View style={styles.badgeMateriaContainer}>
                                <Text style={styles.badgeMateria}>{selectedTutoria.nombre_materia}</Text>
                            </View>
                        </View>

                        <Text style={styles.question}>1. ¿Cómo calificas el dominio y apoyo del tutor? ⭐</Text>
                        <Stars />

                        <Text style={styles.question}>2. Cuéntanos tu experiencia u observaciones:</Text>
                        <TextInput 
                            style={styles.input}
                            placeholder="Escribe aquí de forma constructiva tu opinión sobre la tutoría, pa..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            numberOfLines={4}
                            value={comentario}
                            onChangeText={setComentario}
                        />

                        <TouchableOpacity 
                            style={[styles.btnSubmit, submitting && { opacity: 0.7 }]} 
                            onPress={handleSubmit}
                            disabled={submitting}
                            activeOpacity={0.8}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <>
                                    <Text style={styles.btnSubmitText}>Enviar Calificación</Text>
                                    <Ionicons name="paper-plane" size={18} color="#fff" style={{ marginLeft: 10 }} />
                                </>
                            )}
                        </TouchableOpacity>
                    </Animated.ScrollView>
                </KeyboardAvoidingView>
            ) : (
                /* LISTADO EXCLUSIVO DE MATERIAS INSCRITAS PENDIENTES */
                <FlatList 
                    data={tutorias}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={
                        tutorias.length > 0 ? (
                            <View style={styles.introBox}>
                                <Ionicons name="ribbon-outline" size={24} color="#004b93" style={{ marginBottom: 6 }} />
                                <Text style={styles.listIntro}>Aquí están tus materias inscritas. Selecciona al tutor asignado para calificar su labor académica, pa.</Text>
                            </View>
                        ) : null
                    }
                    ListEmptyComponent={
                        <View style={styles.centerEmpty}>
                            <Ionicons name="checkmark-circle-outline" size={62} color="#2ecc71" />
                            <Text style={styles.emptyTextTitle}>¡Todo Al Día, Pa!</Text>
                            <Text style={styles.emptyTextSub}>Ya calificaste a todos tus tutores asignados o no registras inscripciones pendientes en este ciclo.</Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f1f5f9' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, height: 75, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', elevation: 2 },
    backCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#f0f7ff', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '800', color: '#004b93' },
    headerBadge: { backgroundColor: '#004b93', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
    headerBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    loadingText: { marginTop: 12, color: '#64748b', fontWeight: '600', fontSize: 14 },
    
    list: { padding: 20, paddingBottom: 40 },
    introBox: { backgroundColor: '#fff', padding: 16, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.02, shadowRadius: 5 },
    listIntro: { fontSize: 13, color: '#64748b', fontWeight: '500', textAlign: 'center', lineHeight: 18 },
    
    card: { backgroundColor: '#fff', borderRadius: 20, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    iconBookContainer: { backgroundColor: '#e0f2fe', padding: 10, borderRadius: 12 },
    cardMateria: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
    cardTema: { fontSize: 13, color: '#64748b', marginTop: 4, fontWeight: '500' },
    cardSeparator: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 14 },
    tutorDataBox: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#f1f5f9', marginBottom: 15 },
    cardTutorLabel: { fontSize: 9, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, marginBottom: 4 },
    cardTutorName: { fontSize: 14, color: '#004b93', fontWeight: '700' },
    cardTutorEmail: { fontSize: 12, color: '#64748b', marginTop: 2, fontWeight: '400' },
    btnEvaluar: { backgroundColor: '#004b93', height: 45, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, shadowColor: '#004b93', shadowOpacity: 0.2, shadowRadius: 6, elevation: 2 },
    btnEvaluarText: { color: '#fff', fontSize: 13, fontWeight: '700' },

    formView: { flex: 1, padding: 24, backgroundColor: '#fff', margin: 16, borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 15, elevation: 8 },
    btnCerrarForm: { alignSelf: 'flex-end', marginBottom: 5 },
    badgeInfo: { backgroundColor: '#f8fafc', padding: 20, borderRadius: 20, alignItems: 'center', marginBottom: 25, borderWidth: 1, borderColor: '#e2e8f0' },
    badgeLabel: { fontSize: 10, fontWeight: '900', color: '#94a3b8', letterSpacing: 1.5 },
    badgeTutor: { fontSize: 21, fontWeight: '800', color: '#0f172a', marginTop: 6, textAlign: 'center' },
    badgeEmailText: { fontSize: 12, color: '#64748b', marginTop: 2, marginBottom: 10 },
    badgeMateriaContainer: { backgroundColor: '#e0f2fe', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 20 },
    badgeMateria: { fontSize: 13, color: '#004b93', fontWeight: '700' },
    
    question: { fontSize: 14, fontWeight: '700', color: '#334155', marginBottom: 12, lineHeight: 20 },
    starsContainer: { flexDirection: 'row', justifyContent: 'center', marginBottom: 25, marginTop: 5 },
    starIcon: { marginHorizontal: 6 },
    
    input: { backgroundColor: '#f8fafc', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#cbd5e1', color: '#0f172a', fontSize: 14, textAlignVertical: 'top', height: 110, marginBottom: 25, fontWeight: '500' },
    
    btnSubmit: { backgroundColor: '#004b93', height: 54, borderRadius: 16, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', shadowColor: '#004b93', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
    btnSubmitText: { color: '#fff', fontSize: 15, fontWeight: '800' },

    // ESTADO COMPLETADO (NUEVO ICONO CHIVO Y TEXTO)
    centerEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100, paddingHorizontal: 40 },
    emptyTextTitle: { fontSize: 17, fontWeight: '800', color: '#1e293b', marginTop: 14 },
    emptyTextSub: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 6, lineHeight: 18, fontWeight: '500' }
});

export default CalificarTutores;