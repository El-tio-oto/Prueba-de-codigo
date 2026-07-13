import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';

const ChatScreen = ({ route }) => {
  // Recibimos el ID de la tutoría y el nombre del otro usuario
  const { tutoriaId, receptorNombre } = route.params; 
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const flatListRef = useRef();

  useEffect(() => {
    getUser();
    fetchMessages();

    // SUSCRIPCIÓN EN TIEMPO REAL (La magia de Supabase)
    const channel = supabase
      .channel(`tutoria_${tutoriaId}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'mensajes',
        filter: `tutoria_id=eq.${tutoriaId}` 
      }, (payload) => {
        setMessages(prev => [...prev, payload.new]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const getUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user.id);
  };

  const fetchMessages = async () => {
    try {
      const { data, error } = await supabase
        .from('mensajes')
        .select('*')
        .eq('tutoria_id', tutoriaId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setMessages(data || []);
    } catch (error) {
      console.log('Error cargando chat:', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (newMessage.trim() === '') return;

    const messageData = {
      tutoria_id: tutoriaId,
      remitente_id: currentUserId,
      contenido: newMessage,
    };

    const { error } = await supabase.from('mensajes').insert([messageData]);
    if (error) console.log('Error enviando:', error.message);
    setNewMessage('');
  };

  const renderMessage = ({ item }) => {
    const isMine = item.remitente_id === currentUserId;
    return (
      <View style={[styles.bubble, isMine ? styles.myBubble : styles.otherBubble]}>
        <Text style={[styles.messageText, isMine ? styles.myText : styles.otherText]}>
          {item.contenido}
        </Text>
      </View>
    );
  };

  if (loading) return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
      keyboardVerticalOffset={90}
      style={styles.container}
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{receptorNombre}</Text>
        <View style={styles.onlineBadge} />
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id.toString()}
        renderItem={renderMessage}
        contentContainerStyle={styles.chatPadding}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      <View style={styles.inputArea}>
        <TextInput
          style={styles.input}
          placeholder="Escribí un mensaje, pa..."
          value={newMessage}
          onChangeText={setNewMessage}
          multiline
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
          <MaterialCommunityIcons name="send" size={24} color="#FFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7F9' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { 
    padding: 20, 
    paddingTop: 50, 
    backgroundColor: '#FFF', 
    flexDirection: 'row', 
    alignItems: 'center',
    elevation: 2 
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: Colors.primary },
  onlineBadge: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#4CAF50', marginLeft: 8 },
  chatPadding: { padding: 15 },
  bubble: { padding: 12, borderRadius: 15, marginVertical: 4, maxWidth: '80%' },
  myBubble: { alignSelf: 'flex-end', backgroundColor: Colors.primary, borderBottomRightRadius: 2 },
  otherBubble: { alignSelf: 'flex-start', backgroundColor: '#FFF', borderBottomLeftRadius: 2, elevation: 1 },
  messageText: { fontSize: 15 },
  myText: { color: '#FFF' },
  otherText: { color: '#333' },
  inputArea: { flexDirection: 'row', padding: 15, backgroundColor: '#FFF', alignItems: 'center' },
  input: { flex: 1, backgroundColor: '#F0F2F5', borderRadius: 25, paddingHorizontal: 15, paddingVertical: 8, marginRight: 10, maxHeight: 100 },
  sendBtn: { backgroundColor: Colors.primary, width: 45, height: 45, borderRadius: 23, justifyContent: 'center', alignItems: 'center' }
});

export default ChatScreen;