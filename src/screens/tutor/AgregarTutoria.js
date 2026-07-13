import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, TextInput, 
    Alert, ActivityIndicator, ScrollView, ImageBackground 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const LOGO_BACKGROUND = require('../../../assets/Logo-8.5.jpg');
const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const CreateTutoring = ({ navigation }) => {
    const [loading, setLoading] = useState(false);
    const [loadingCarreras, setLoadingCarreras] = useState(true);
    const [carrerasList, setCarrerasList] = useState([]);
    
    // Estados del Formulario
    const [carreraSeleccionada, setCarreraSeleccionada] = useState(null);
    const [dropdownVisible, setDropdownVisible] = useState(false);
    const [materia, setMateria] = useState('');
    const [tema, setTema] = useState('');
    
    // Restricciones de Tiempo y Cupos
    const [diaSeleccionado, setDiaSeleccionado] = useState(null);
    const [duracionHoras, setDuracionHoras] = useState(''); 
    const [horaInicio, setHoraInicio] = useState(''); 
    const [cuposMaximos, setCuposMaximos] = useState('15');

    useEffect(() => {
        fetchCarrerasUDB();
    }, []);

    const fetchCarrerasUDB = async () => {
        try {
            setLoadingCarreras(true);
            const { data, error } = await supabase
                .from('carreras')
                .select('*')
                .order('nombre_carrera', { ascending: true });

            if (error) throw error;
            setCarrerasList(data || []);
        } catch (err) {
            Alert.alert("Error", "No se pudieron jalar las carreras, pa.");
        } finally {
            setLoadingCarreras(false);
        }
    };

    // Convierte un string de hora (ej: "08:00 AM" o "01:30 PM") a minutos totales desde la medianoche
    const convertirHoraAMinutos = (horaTexto) => {
        const regex = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i;
        const match = horaTexto.trim().match(regex);
        if (!match) return null;

        let horas = parseInt(match[1]);
        const minutos = match[2] ? parseInt(match[2]) : 0;
        const ampm = match[3].toUpperCase();

        if (ampm === 'PM' && horas !== 12) horas += 12;
        if (ampm === 'AM' && horas === 12) horas = 0;

        return (horas * 60) + minutos;
    };

    const validarRangoHora = (horaTexto) => {
        const regex = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i;
        const match = horaTexto.trim().match(regex);

        if (!match) return { valido: false, msg: "Formato incorrecto. Usa ej: 08:00 AM o 01:30 PM, pa." };

        let horas = parseInt(match[1]);
        const minutos = match[2] ? parseInt(match[2]) : 0;
        const ampm = match[3].toUpperCase();

        if (horas < 1 || horas > 12 || minutos < 0 || minutos > 59) {
            return { valido: false, msg: "La hora introducida no es válida, pa." };
        }

        const tiempoEnMinutos = convertirHoraAMinutos(horaTexto);
        const limiteInferior = (8 * 60);  
        const limiteSuperior = (15 * 60); 

        if (tiempoEnMinutos < limiteInferior || tiempoEnMinutos > limiteSuperior) {
            return { valido: false, msg: "Horario denegado. Lo más temprano es 8:00 AM y lo más tarde es 3:00 PM, pa." };
        }

        return { valido: true, horaFormateada: `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')} ${ampm}` };
    };

    const handleCrearTutoria = async () => {
        if (!carreraSeleccionada) {
            Alert.alert("Falta Información", "Por favor, selecciona una carrera asociada, pa.");
            return;
        }
        if (!materia.trim() || !tema.trim() || !diaSeleccionado || !horaInicio.trim() || !duracionHoras.trim()) {
            Alert.alert("Campos Vacíos", "Por favor llena todos los campos obligatorios.");
            return;
        }

        const validacionHora = validarRangoHora(horaInicio);
        if (!validacionHora.valido) {
            Alert.alert("Horario no Permitido", validacionHora.msg);
            return;
        }

        const horasNum = parseInt(duracionHoras);
        if (isNaN(horasNum) || horasNum <= 0 || horasNum > 2) {
            Alert.alert("Límite de Tiempo", "Solo podés impartir un máximo de 2 horas por sesión, pa.");
            return;
        }

        const cuposNum = parseInt(cuposMaximos);
        if (isNaN(cuposNum) || cuposNum <= 0 || cuposNum > 15) {
            Alert.alert("Límite de Cupos", "El límite máximo permitido son 15 estudiantes por tutoría, pa.");
            return;
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                Alert.alert("Error de Sesión", "No se encontró tu sesión activa.");
                return;
            }

            // --- VALIDACIÓN DE TRASLAPE DE HORARIOS ---
            const { data: tutoriasExistentes, error: errorFetch } = await supabase
                .from('materias')
                .select('horario, nombre_materia')
                .eq('tutor_id', user.id);

            if (errorFetch) throw errorFetch;

            const nuevosMinutosInicio = convertirHoraAMinutos(horaInicio);
            const nuevosMinutosFin = nuevosMinutosInicio + (horasNum * 60);

            if (tutoriasExistentes && tutoriasExistentes.length > 0) {
                for (const tutoria of tutoriasExistentes) {
                    const stringHorario = tutoria.horario; 
                    
                    if (stringHorario.startsWith(diaSeleccionado)) {
                        const regexExtraccion = /de\s+(\d{1,2}:\d{2}\s*(?:AM|PM))\s*\((\d+)\s*hora/i;
                        const matchExtraccion = stringHorario.match(regexExtraccion);

                        if (matchExtraccion) {
                            const horaExistenteTexto = matchExtraccion[1];
                            const duracionExistenteHoras = parseInt(matchExtraccion[2]);

                            const existenteMinutosInicio = convertirHoraAMinutos(horaExistenteTexto);
                            const existenteMinutosFin = existenteMinutosInicio + (duracionExistenteHoras * 60);

                            if (nuevosMinutosInicio < existenteMinutosFin && nuevosMinutosFin > existenteMinutosInicio) {
                                Alert.alert(
                                    "Horario Ocupado",
                                    `Ya tenés la tutoría de "${tutoria.nombre_materia}" programada en ese rango horario del ${diaSeleccionado}, pa.`
                                );
                                setLoading(false);
                                return;
                            }
                        }
                    }
                }
            }

            const horarioFormateado = `${diaSeleccionado} de ${validacionHora.horaFormateada} (${horasNum} ${horasNum === 1 ? 'hora' : 'horas'})`;
            
            // --- INSERCIÓN DEFINITIVA Y ESPONTÁNEA CON ID ASIGNADO ---
            const idDelTutorLogueado = user.id;

            const { error } = await supabase
                .from('materias') 
                .insert([
                    {
                        tutor_id: idDelTutorLogueado,
                        carrera_id: carreraSeleccionada.id, 
                        nombre_materia: materia.trim(),       
                        tema: tema.trim(),
                        horario: horarioFormateado,
                        cupos_maximos: cuposNum
                    }
                ]);

            if (error) throw error;

            Alert.alert(
                "¡Tutoría Iniciada!", 
                `Se habilitó la materia ${materia} de forma exitosa en el sistema.`,
                [{ text: "Excelente", onPress: () => navigation.navigate('TutorHome') }]
            );

            // Reset Form
            setMateria('');
            setTema('');
            setDiaSeleccionado(null);
            setHoraInicio('');
            setDuracionHoras('');
            setCuposMaximos('15');
            setCarreraSeleccionada(null);

        } catch (err) {
            Alert.alert("Fallo al guardar", err.message || "Hubo un error con la base de datos.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="arrow-back-outline" size={24} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Iniciar Nueva Tutoría</Text>
            </View>

            <ImageBackground source={LOGO_BACKGROUND} style={styles.contentBackground} imageStyle={styles.backgroundImageStyle} resizeMode="contain">
                <ScrollView contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled">
                    
                    <Text style={styles.sectionSubtitle}>Apertura un espacio académico controlado para la UDB, pa.</Text>

                    <Text style={styles.inputLabel}>1. Selecciona la Carrera Destinada:</Text>
                    {loadingCarreras ? (
                        <View style={styles.loaderInputRow}>
                            <ActivityIndicator size="small" color="#004b93" />
                            <Text style={styles.loaderInputText}> Cargando catálogo...</Text>
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.dropdownSelector} onPress={() => setDropdownVisible(!dropdownVisible)}>
                            <Text style={styles.dropdownSelectorText}>
                                {carreraSeleccionada ? carreraSeleccionada.nombre_carrera : "--- Elige una Carrera de la UDB ---"}
                            </Text>
                            <Ionicons name={dropdownVisible ? "chevron-up" : "chevron-down"} size={20} color="#7f8c8d" />
                        </TouchableOpacity>
                    )}

                    {dropdownVisible && !loadingCarreras && (
                        <View style={styles.dropdownContainer}>
                            {carrerasList.map((carrera) => (
                                <TouchableOpacity 
                                    key={carrera.id.toString()} 
                                    style={styles.dropdownItem} 
                                    onPress={() => { setCarreraSeleccionada(carrera); setDropdownVisible(false); }}
                                >
                                    <Text style={styles.dropdownItemText}>{carrera.nombre_carrera}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}

                    <Text style={styles.inputLabel}>2. Nombre de la Materia:</Text>
                    <TextInput style={styles.input} placeholder="Ej: Programación Orientada a Objetos" value={materia} onChangeText={setMateria} placeholderTextColor="#a0a0a0"/>

                    <Text style={styles.inputLabel}>3. Tema General o Enfoque:</Text>
                    <TextInput style={styles.input} placeholder="Ej: Estructuras de datos en Java" value={tema} onChangeText={setTema} placeholderTextColor="#a0a0a0"/>

                    <Text style={styles.inputLabel}>4. Selecciona el Día (Lunes a Sábado):</Text>
                    <View style={styles.diasContainer}>
                        {DIAS_SEMANA.map((dia) => {
                            const seleccionado = diaSeleccionado === dia;
                            return (
                                <TouchableOpacity key={dia} style={[styles.diaChip, seleccionado && styles.diaChipSeleccionado]} onPress={() => setDiaSeleccionado(dia)}>
                                    <Text style={[styles.diaChipText, seleccionado && styles.diaChipTextSeleccionado]}>{dia}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <View style={styles.rowInputs}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.inputLabel}>5. Hora (8:00 AM - 3:00 PM):</Text>
                            <TextInput style={styles.input} placeholder="Ej: 09:00 AM" value={horaInicio} onChangeText={setHoraInicio} placeholderTextColor="#a0a0a0"/>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>Duración (Máx 2 horas):</Text>
                            <TextInput style={styles.input} placeholder="Ej: 2" value={duracionHoras} onChangeText={(text) => setDuracionHoras(text.replace(/[^0-9]/g, ''))} keyboardType="numeric" maxLength={1} placeholderTextColor="#a0a0a0"/>
                        </View>
                    </View>

                    <Text style={styles.inputLabel}>6. Cupos Límite (Máximo 15):</Text>
                    <TextInput style={styles.input} placeholder="Ej: 15" value={cuposMaximos} onChangeText={(text) => setCuposMaximos(text.replace(/[^0-9]/g, ''))} keyboardType="numeric" maxLength={2} placeholderTextColor="#a0a0a0"/>

                    <TouchableOpacity style={styles.submitBtn} onPress={handleCrearTutoria} disabled={loading}>
                        {loading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.submitBtnText}>Habilitar e Iniciar Tutoría</Text>}
                    </TouchableOpacity>

                </ScrollView>
            </ImageBackground>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { flexDirection: 'row', alignItems: 'center', height: 64, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f2f2f2', paddingHorizontal: 8 },
    backButton: { padding: 8, marginRight: 4 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },
    contentBackground: { flex: 1, backgroundColor: '#f4f6f9' },
    backgroundImageStyle: { opacity: 0.04, transform: [{ scale: 0.85 }] },
    formContainer: { padding: 20 },
    sectionSubtitle: { fontSize: 13, color: '#7f8c8d', marginBottom: 10, textAlign: 'center' },
    inputLabel: { fontSize: 14, fontWeight: '600', color: '#2c3e50', marginBottom: 6, marginTop: 15 },
    input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, paddingHorizontal: 12, height: 45, color: '#2c3e50' },
    loaderInputRow: { flexDirection: 'row', alignItems: 'center', height: 45 },
    loaderInputText: { fontSize: 13, color: '#7f8c8d' },
    dropdownSelector: { flexDirection: 'row', backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, paddingHorizontal: 12, height: 45, alignItems: 'center', justifyContent: 'space-between' },
    dropdownSelectorText: { fontSize: 14, color: '#2c3e50' },
    dropdownContainer: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, marginTop: 4, paddingVertical: 5 },
    dropdownItem: { paddingHorizontal: 15, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f2f6' },
    dropdownItemText: { fontSize: 13, color: '#57606f' },
    diasContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
    diaChip: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20 },
    diaChipSeleccionado: { backgroundColor: '#004b93', borderColor: '#004b93' },
    diaChipText: { fontSize: 13, color: '#2c3e50' },
    diaChipTextSeleccionado: { color: '#fff', fontWeight: 'bold' },
    rowInputs: { flexDirection: 'row', justifyContent: 'space-between' },
    submitBtn: { backgroundColor: '#27ae60', height: 48, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 35 },
    submitBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' }
});

export default CreateTutoring;