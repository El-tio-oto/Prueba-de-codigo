import React, { useEffect, useState, useRef } from 'react';
import { 
    View, Text, StyleSheet, FlatList, TextInput, 
    TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, Alert, ImageBackground, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase';
import { StorageService } from '../../api/storage'; 
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';

const LOGO_BACKGROUND = require('../../../assets/Logo-8.5.jpg');

const TutorChatRoom = ({ route, navigation }) => {
    const { roomId, targetUser } = route.params;
    const [messages, setMessages] = useState([]);
    const [textMessage, setTextMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [myId, setMyId] = useState(null);
    const [myRole, setMyRole] = useState(null); 
    
    // --- ESTADO DE RESTRICCIÓN (EL CERROJO) ---
    const [isRestricted, setIsRestricted] = useState(false);
    
    const recordingRef = useRef(null);
    const [isRecording, setIsRecording] = useState(false);
    const [playingAudioUrl, setPlayingAudioUrl] = useState(null);
    const soundObject = useRef(new Audio.Sound());

    const flatListRef = useRef();

    // Correo del Administrador Principal a proteger
    const ADMIN_EMAIL_PROTECTED = 'otonielloarcamontenegro.50@gmail.com';

    useEffect(() => {
        const setupChat = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    setMyId(user.id);
                    
                    // Traer mi rol desde la tabla profiles
                    const { data: profileData } = await supabase
                        .from('profiles')
                        .select('role') 
                        .eq('id', user.id)
                        .single();
                    
                    if (profileData) setMyRole(profileData.role);
                }

                try {
                    await Audio.requestPermissionsAsync();
                    await Audio.setAudioModeAsync({
                        allowsRecordingIOS: false,
                        playsInSilentModeIOS: true,
                    });
                } catch (audioErr) {
                    console.log("Error inicialización audio:", audioErr);
                }

                // Cargar mensajes y estado inicial en paralelo para evitar retrasos de renderizado
                await Promise.all([
                    checkRestrictionStatus(),
                    fetchMessages()
                ]);
            } catch (err) {
                console.error("Error en setupChat:", err);
            } finally {
                setLoading(false);
            }
        };

        setupChat();

        // --- SUSCRIPCIÓN EN TIEMPO REAL OPTIMIZADA Y COMPLETA ---
        const channel = supabase
            .channel(`room-${roomId}`)
            .on('postgres_changes', { 
                event: 'INSERT', 
                schema: 'public', 
                table: 'messages', 
                filter: `room_id=eq.${roomId}` 
            }, (payload) => {
                const newMsg = payload.new;

                // Actualizar inmediatamente el estado del cerrojo en base al mensaje entrante
                if (newMsg.reportado === true || String(newMsg.reportado) === 'true') {
                    setIsRestricted(true);
                } else if (newMsg.message && newMsg.message.includes("desbloqueado")) {
                    setIsRestricted(false);
                }
                
                // Conexión garantizada para cualquier tipo de mensaje nuevo entrante
                setMessages(prev => {
                    if (prev.some(msg => msg.id === newMsg.id)) return prev;
                    return [...prev, newMsg];
                });

                // Auto scroll al recibir mensajes nuevos
                setTimeout(() => {
                    flatListRef.current?.scrollToEnd({ animated: true });
                }, 150);
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'messages',
                filter: `room_id=eq.${roomId}`
            }, (payload) => {
                setMessages(prev => prev.map(msg => msg.id === payload.new.id ? payload.new : msg));
                checkRestrictionStatus();
            })
            .on('postgres_changes', {
                event: 'DELETE',
                schema: 'public',
                table: 'messages',
                filter: `room_id=eq.${roomId}`
            }, (payload) => {
                setMessages(prev => prev.filter(msg => msg.id !== payload.old.id));
                checkRestrictionStatus();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
            soundObject.current.unloadAsync().catch(() => {});
            if (recordingRef.current) {
                recordingRef.current.stopAndUnloadAsync().catch(() => {});
            }
        };
    }, [roomId]);

    // --- Decisión basada en marcas de tiempo exactas ---
    const checkRestrictionStatus = async () => {
        try {
            // 1. Buscamos el último mensaje reportado (Bloqueo)
            const { data: lastRestrictedMsg } = await supabase
                .from('messages')
                .select('created_at')
                .eq('room_id', roomId)
                .eq('reportado', true)
                .order('created_at', { ascending: false })
                .limit(1);

            // 2. Buscamos el último mensaje de desbloqueo por texto del sistema
            const { data: lastUnlockedMsg } = await supabase
                .from('messages')
                .select('created_at')
                .eq('room_id', roomId)
                .ilike('message', '%desbloqueado%')
                .order('created_at', { ascending: false })
                .limit(1);

            if (lastRestrictedMsg && lastRestrictedMsg.length > 0) {
                if (lastUnlockedMsg && lastUnlockedMsg.length > 0) {
                    const timeBloqueo = new Date(lastRestrictedMsg[0].created_at).getTime();
                    const timeDesbloqueo = new Date(lastUnlockedMsg[0].created_at).getTime();
                    
                    setIsRestricted(timeBloqueo > timeDesbloqueo);
                } else {
                    setIsRestricted(true);
                }
            } else {
                setIsRestricted(false);
            }
        } catch (err) {
            console.error("Error al calcular cerrojo:", err);
        }
    };

    const fetchMessages = async () => {
        const { data, error } = await supabase
            .from('messages')
            .select('*')
            .eq('room_id', roomId)
            .order('created_at', { ascending: true });

        if (!error && data) {
            setMessages(data);
        }
    };

    const handleRestrictToggle = () => {
        if (targetUser?.email === ADMIN_EMAIL_PROTECTED || targetUser?.role === 'admin' || targetUser?.rol === 'admin') {
            if (!isRestricted) {
                Alert.alert("Acción Denegada", "Este usuario cuenta con privilegios de Administrador y no puede ser restringido.");
                return;
            }
        }

        if (myRole === 'tutor' && (targetUser?.role === 'admin' || targetUser?.rol === 'admin' || targetUser?.email === ADMIN_EMAIL_PROTECTED)) {
            Alert.alert("Acción Denegada", "Como Tutor no tienes los permisos requeridos para gestionar el estado de un Administrador.");
            return;
        }

        if (isRestricted) {
            Alert.alert(
                "Desbloquear Chat",
                "¿Deseas habilitar nuevamente la opción de enviar mensajes en este chat?",
                [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Sí, Desbloquear", onPress: () => updateRestrictionInDB(false) }
                ]
            );
        } else {
            Alert.alert(
                "🚨 RESTRINGIR USUARIO",
                "¿Estás seguro de que deseas restringir este chat? Se bloqueará el envío de mensajes.",
                [
                    { text: "Cancelar", style: "cancel" },
                    { 
                        text: "Sí, Continuar", 
                        style: "destructive",
                        onPress: () => {
                            Alert.alert(
                                "⚠️ CONFIRMACIÓN FINAL",
                                "Esta acción aplicará un cerrojo inmediato. ¿Confirmas la restricción?",
                                [
                                    { text: "Cancelar", style: "cancel" },
                                    { text: "RESTRINGIR AHORA", style: "destructive", onPress: () => updateRestrictionInDB(true) }
                                ]
                            );
                        } 
                    }
                ]
            );
        }
    };

    const updateRestrictionInDB = async (status) => {
        setLoading(true);
        try {
            if (status === true) {
                // Al RESTRINGIR
                const { error } = await supabase
                    .from('messages')
                    .insert({
                        room_id: roomId,
                        sender_id: myId,
                        message: "🚫 Chat Restringido Temporalmente",
                        reportado: true
                    });
                if (error) throw error;
            } else {
                // Al DESBLOQUEAR: Seteamos a FALSE los viejos reportes activos de la sala
                const { error: updateError } = await supabase
                    .from('messages')
                    .update({ reportado: false })
                    .eq('room_id', roomId)
                    .eq('reportado', true); 
                
                if (updateError) throw updateError;

                // Dejamos la marca cronológica definitiva de desbloqueo
                const { error: insertError } = await supabase
                    .from('messages')
                    .insert({
                        room_id: roomId,
                        sender_id: myId,
                        message: "🔓 El chat ha sido desbloqueado.",
                        reportado: false
                    });
                if (insertError) throw insertError;
            }

            setIsRestricted(status);
            await fetchMessages(); // Sincroniza la UI de inmediato para evitar desajustes
            Alert.alert("Éxito", status ? "Chat restringido con éxito." : "Chat desbloqueado con éxito.");
        } catch (err) {
            console.error(err);
            Alert.alert("Error", "No se pudo actualizar el estado en el servidor.");
        } finally {
            setLoading(false);
        }
    };

    const handleLongPressMessage = (messageId, senderId, audioUrl) => {
        const isMe = senderId === myId;
        if (!isMe) return; 

        Alert.alert(
            "Eliminar mensaje",
            "¿Quieres eliminar este mensaje para todos?",
            [
                { text: "Cancelar", style: "cancel" },
                { text: "Eliminar", style: "destructive", onPress: () => deleteMessage(messageId, audioUrl) }
            ]
        );
    };

    const deleteMessage = async (messageId, audioUrl) => {
        if (audioUrl) {
            try {
                const fileName = audioUrl.split('/').pop();
                await StorageService.deleteFile('chat-audios', fileName);
            } catch (err) {
                console.log("No se pudo borrar el archivo de audio físico:", err);
            }
        }

        const { error } = await supabase
            .from('messages')
            .delete()
            .eq('id', messageId);

        if (error) {
            Alert.alert("Error", "No se pudo eliminar el mensaje.");
        } else {
            setMessages(prev => prev.filter(msg => msg.id !== messageId));
        }
    };

    const formatTime = (dateString) => {
        try {
            const date = new Date(dateString);
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        } catch {
            return '';
        }
    };

    const getFormatDateLabel = (dateString) => {
        try {
            const messageDate = new Date(dateString);
            const today = new Date();
            const yesterday = new Date();
            yesterday.setDate(today.getDate() - 1);

            if (messageDate.toDateString() === today.toDateString()) return "Hoy";
            if (messageDate.toDateString() === yesterday.toDateString()) return "Ayer";
            return messageDate.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
        } catch {
            return '';
        }
    };

    const handleSendTextMessage = async () => {
        if (isRestricted) {
            Alert.alert("Error", "El chat se encuentra restringido.");
            return; 
        }
        if (textMessage.trim() === '') return;
        const msgToSend = textMessage;
        setTextMessage('');

        const { error } = await supabase
            .from('messages')
            .insert({
                room_id: roomId,
                sender_id: myId,
                message: msgToSend,
                reportado: false 
            });

        if (error) Alert.alert("Error", "No se pudo enviar el mensaje.");
    };

    const startRecording = async () => {
        if (isRestricted || isRecording || recordingRef.current) return; 
        try {
            await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
            const { recording: newRecording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.HIGH_QUALITY
            );
            recordingRef.current = newRecording;
            setIsRecording(true);
        } catch (err) {
            setIsRecording(false);
            Alert.alert("Error", "No se pudo activar el micrófono.");
        }
    };

    const stopRecording = async () => {
        if (isRestricted || !isRecording || !recordingRef.current) return;
        setIsRecording(false);
        try {
            const currentRecording = recordingRef.current;
            recordingRef.current = null;
            await currentRecording.stopAndUnloadAsync();
            const uri = currentRecording.getURI();
            await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
            if (uri) uploadAndSendAudio(uri);
        } catch (err) {
            console.error(err);
        }
    };

    const uploadAndSendAudio = async (fileUri) => {
        if (isRestricted) return;
        try {
            const fileName = `${Date.now()}-${myId}.m4a`;
            const formData = new FormData();
            formData.append('file', {
                uri: Platform.OS === 'android' ? fileUri : fileUri.replace('file://', ''),
                name: fileName,
                type: 'audio/m4a',
            });

            const publicUrl = await StorageService.uploadFile('chat-audios', fileName, formData);
            if (!publicUrl) throw new Error("No URL");

            await supabase.from('messages').insert({
                room_id: roomId,
                sender_id: myId,
                message: '🎙️ Nota de voz',
                audio_url: publicUrl,
                reportado: false
            });
        } catch (err) {
            Alert.alert("Error", "No se pudo enviar el audio.");
        }
    };

    const playAudio = async (url) => {
        try {
            if (playingAudioUrl === url) {
                await soundObject.current.stopAsync();
                setPlayingAudioUrl(null);
                return;
            }
            await soundObject.current.unloadAsync();
            await soundObject.current.loadAsync({ uri: url });
            setPlayingAudioUrl(url);
            await soundObject.current.playAsync();
            soundObject.current.setOnPlaybackStatusUpdate((s) => { if (s.didJustFinish) setPlayingAudioUrl(null); });
        } catch (err) { console.error(err); }
    };

    const renderMessageItem = ({ item, index }) => {
        const isMe = item.sender_id === myId;
        let showDateLabel = false;
        const currentMsgDate = new Date(item.created_at).toDateString();
        
        if (index === 0) {
            showDateLabel = true;
        } else if (messages[index - 1]) {
            const prevMsgDate = new Date(messages[index - 1].created_at).toDateString();
            if (currentMsgDate !== prevMsgDate) showDateLabel = true;
        }

        const isSystemMessage = item.reportado === true || String(item.reportado) === 'true' || (item.message && item.message.includes("desbloqueado"));

        if (isSystemMessage) {
            return (
                <View style={styles.itemContainer}>
                    {showDateLabel && (
                        <View style={styles.dateLabelContainer}>
                            <Text style={styles.dateLabelText}>{getFormatDateLabel(item.created_at)}</Text>
                        </View>
                    )}
                    <View style={styles.systemMsgContainer}>
                        <Text style={styles.systemMsgText}>{item.message}</Text>
                    </View>
                </View>
            );
        }

        return (
            <View style={styles.itemContainer}>
                {showDateLabel && (
                    <View style={styles.dateLabelContainer}>
                        <Text style={styles.dateLabelText}>{getFormatDateLabel(item.created_at)}</Text>
                    </View>
                )}

                <TouchableOpacity 
                    activeOpacity={0.8}
                    onLongPress={() => handleLongPressMessage(item.id, item.sender_id, item.audio_url)}
                    style={[styles.msgContainer, isMe ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}
                >
                    <View style={[styles.msgBubble, isMe ? styles.myMsg : styles.theirMsg]}>
                        {item.audio_url ? (
                            <View style={styles.audioWrapper}>
                                <TouchableOpacity onPress={() => playAudio(item.audio_url)} style={isMe ? styles.playBtnMe : styles.playBtnTheir}>
                                    <Ionicons 
                                        name={playingAudioUrl === item.audio_url ? "pause" : "play"} 
                                        size={22} 
                                        color={isMe ? "#004b93" : "#fff"} 
                                    />
                                </TouchableOpacity>
                                <View style={styles.audioContent}>
                                    <View style={styles.waveContainer}>
                                        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                                            <View key={i} style={[styles.waveBar, { height: (i * 3) % 12 + 6, backgroundColor: isMe ? '#fff' : '#004b93' }]} />
                                        ))}
                                    </View>
                                    <Text style={[styles.audioText, isMe ? { color: '#fff' } : { color: '#1c1e21' }]}>Nota de voz</Text>
                                </View>
                            </View>
                        ) : (
                            <Text style={[styles.msgText, isMe ? { color: '#fff' } : { color: '#1c1e21' }]}>
                                {item.message}
                            </Text>
                        )}
                        <Text style={[styles.msgTime, isMe ? { color: '#d1d1d1' } : { color: '#7f8c8d' }]}>
                            {formatTime(item.created_at)}
                        </Text>
                    </View>
                </TouchableOpacity>
            </View>
        );
    };

    // --- FORMATEO INTELIGENTE DE NOMBRE DE CABECERA ---
    let targetName = targetUser?.displayName || targetUser?.nombre || '';
    if (!targetName && targetUser?.email) {
        if (targetUser.email.includes('@alumno.udb.edu.sv')) {
            const carnet = targetUser.email.split('@')[0];
            targetName = `${carnet.substring(0,2).toUpperCase()} ${carnet.substring(2)} (Alumno)`;
        } else {
            targetName = targetUser.email.split('@')[0];
        }
    }
    if (!targetName) targetName = "Usuario";

    return (
        <SafeAreaView style={styles.container}>
            {/* --- CABECERA --- */}
            <View style={styles.chatHeader}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#004b93" />
                </TouchableOpacity>
                
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                    {targetUser?.avatarUrl || targetUser?.avatar_url ? (
                        <Image source={{ uri: targetUser.avatarUrl || targetUser.avatar_url }} style={styles.headerAvatarImage} />
                    ) : (
                        <View style={styles.headerAvatarCircle}>
                            <Text style={styles.headerAvatarText}>{targetName.substring(0,2).toUpperCase()}</Text>
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={styles.headerName} numberOfLines={1}>{targetName}</Text>
                        <Text style={[styles.headerStatus, isRestricted && { color: '#e74c3c', fontWeight: 'bold' }]} numberOfLines={1}>
                            {isRestricted ? "🚫 Cuenta Restringida" : targetUser?.email}
                        </Text>
                    </View>
                </View>

                {/* BOTÓN PROTEGIDO CONTRA EL ADMIN PRINCIPAL */}
                {targetUser?.email !== ADMIN_EMAIL_PROTECTED && targetUser?.role !== 'admin' && targetUser?.rol !== 'admin' && (
                    <TouchableOpacity 
                        style={[styles.actionHeaderBtn, isRestricted ? styles.btnUnlockGreen : styles.btnRestrictRed]} 
                        onPress={handleRestrictToggle}
                    >
                        <Ionicons name={isRestricted ? "lock-open" : "shield-alert"} size={16} color="#fff" />
                        <Text style={styles.actionBtnText}>{isRestricted ? "Desbloquear" : "Restringir"}</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* --- FONDO DEL CHAT --- */}
            <ImageBackground source={LOGO_BACKGROUND} style={styles.chatBackground} imageStyle={styles.backgroundImageStyle} resizeMode="contain">
                {loading ? (
                    <View style={styles.centerContainer}><ActivityIndicator size="large" color="#004b93" /></View>
                ) : (
                    <FlatList
                        ref={flatListRef}
                        data={messages}
                        keyExtractor={(item) => item.id}
                        renderItem={renderMessageItem}
                        contentContainerStyle={styles.messagesList}
                        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                    />
                )}
            </ImageBackground>

            {/* --- BARRA DE ENTRADA INTELIGENTE BLINDADA --- */}
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                {isRestricted ? (
                    <View style={styles.restrictedBanner}>
                        <Ionicons name="lock-closed" size={18} color="#7f8c8d" style={{ marginRight: 8 }} />
                        <Text style={styles.restrictedBannerText}>No puedes enviar mensajes a este chat restringido.</Text>
                    </View>
                ) : (
                    <View style={styles.inputBar}>
                        <TextInput
                            style={styles.textInput}
                            placeholder={isRecording ? "Grabando..." : "Mensaje..."}
                            placeholderTextColor="#7f8c8d"
                            value={textMessage}
                            onChangeText={setTextMessage}
                            editable={!isRecording}
                        />
                        
                        {textMessage.trim().length > 0 ? (
                            <TouchableOpacity style={styles.sendBtn} onPress={handleSendTextMessage}>
                                <Ionicons name="send" size={20} color="#fff" />
                            </TouchableOpacity>
                        ) : (
                            <TouchableOpacity 
                                style={[styles.sendBtn, isRecording ? { backgroundColor: '#e74c3c' } : { backgroundColor: '#004b93' }]} 
                                onPressIn={startRecording}
                                onPressOut={stopRecording}
                            >
                                <Ionicons name={isRecording ? "mic" : "mic-outline"} size={22} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </View>
                )}
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    chatHeader: { flexDirection: 'row', alignItems: 'center', height: 74, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f2f2f2', paddingHorizontal: 10 },
    backBtn: { padding: 8, marginRight: 2 },
    headerAvatarImage: { width: 38, height: 38, borderRadius: 19, marginRight: 10, backgroundColor: '#eee' },
    headerAvatarCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    headerAvatarText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
    headerName: { fontSize: 15, fontWeight: 'bold', color: '#004b93' },
    headerStatus: { fontSize: 11, color: '#7f8c8d' },
    actionHeaderBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, marginLeft: 5 },
    btnRestrictRed: { backgroundColor: '#e74c3c' },
    btnUnlockGreen: { backgroundColor: '#2ecc71' },
    actionBtnText: { color: '#fff', fontSize: 11, fontWeight: '700', marginLeft: 4 },
    chatBackground: { flex: 1, backgroundColor: '#f4f6f9' },
    backgroundImageStyle: { opacity: 0.07, transform: [{ scale: 0.85 }] }, 
    messagesList: { padding: 15, paddingBottom: 20 },
    itemContainer: { width: '100%' },
    dateLabelContainer: { alignSelf: 'center', backgroundColor: '#e1e5eb', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, marginVertical: 14 },
    dateLabelText: { fontSize: 11, fontWeight: '600', color: '#546e7a' },
    msgContainer: { marginBottom: 10, maxWidth: '82%' },
    msgBubble: { padding: 10, borderRadius: 18, elevation: 1 },
    myMsg: { backgroundColor: '#004b93', borderBottomRightRadius: 2 },
    theirMsg: { backgroundColor: '#eef1f6', borderBottomLeftRadius: 2, borderWidth: 1, borderColor: '#e2e7ee' },
    msgText: { fontSize: 15, lineHeight: 20, marginBottom: 2 },
    msgTime: { fontSize: 10, textAlign: 'right', marginTop: 2 },
    audioWrapper: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 2, width: 210 },
    playBtnMe: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    playBtnTheir: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    audioContent: { flex: 1, justifyContent: 'center' },
    waveContainer: { flexDirection: 'row', alignItems: 'center', height: 16, marginBottom: 4 },
    waveBar: { width: 3, borderRadius: 2, marginHorizontal: 1 },
    audioText: { fontSize: 12, fontWeight: '500' },
    inputBar: { flexDirection: 'row', padding: 12, backgroundColor: '#fff', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#f2f2f2' },
    textInput: { flex: 1, backgroundColor: '#f8f9fa', borderRadius: 22, paddingHorizontal: 16, height: 44, marginRight: 10, borderWidth: 1, borderColor: '#e9ecef', color: '#2c3e50', fontSize: 15 },
    sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center' },
    restrictedBanner: { height: 50, backgroundColor: '#e6e9ed', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#bdc3c7' },
    restrictedBannerText: { color: '#7f8c8d', fontSize: 13, fontWeight: '600' },
    systemMsgContainer: {
        alignSelf: 'center',
        backgroundColor: '#fff3cd', 
        borderWidth: 1,
        borderColor: '#ffeeba',
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderRadius: 12,
        marginVertical: 8,
        maxWidth: '85%',
        elevation: 1
    },
    systemMsgText: {
        fontSize: 12,
        color: '#856404', 
        textAlign: 'center',
        fontWeight: '600'
    }
});

export default TutorChatRoom;