import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';

const HomeScreen = ({ navigation }) => {
  const [nombre, setNombre] = useState('Bicho');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getProfile();
  }, []);

  async function getProfile() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('profiles')
          .select('nombre')
          .eq('id', user.id)
          .single();
        if (data) setNombre(data.nombre);
      }
    } catch (error) {
      console.log('Error cargando perfil:', error.message);
    } finally {
      setLoading(false);
    }
  }

  const MenuCard = ({ title, icon, color, onPress, subtitle }) => (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
        <MaterialCommunityIcons name={icon} size={32} color={color} />
      </View>
      <View style={styles.cardTextContainer}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSubtitle}>{subtitle}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color="#CCC" />
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* HEADER DE BIENVENIDA */}
        <View style={styles.header}>
          <View>
            <Text style={styles.welcomeText}>¡Qué onda, {nombre}! 👋</Text>
            <Text style={styles.headerSubtitle}>¿Qué vamos a estudiar hoy?</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <MaterialCommunityIcons name="account-circle" size={45} color={Colors.secondary} />
          </TouchableOpacity>
        </View>

        {/* SECCIÓN DE BOTONES PRINCIPALES */}
        <View style={styles.menuGrid}>
          <MenuCard 
            title="GemiUdemi IA" 
            subtitle="Tu tutor 24/7 con Inteligencia Artificial"
            icon="robot" 
            color="#9C27B0" 
            onPress={() => navigation.navigate('GemiUdemi')} 
          />
          
          <MenuCard 
            title="Mis Tutorías" 
            subtitle="Clases agendadas con tutores UDB"
            icon="calendar-clock" 
            color={Colors.primary} 
            onPress={() => navigation.navigate('Tutorias')} 
          />

          <MenuCard 
            title="Material de Apoyo" 
            subtitle="Guías, PDFs y recursos de clase"
            icon="file-document-multiple" 
            color="#FF9800" 
            onPress={() => navigation.navigate('Materiales')} 
          />
        </View>

        {/* SECCIÓN DE PRÓXIMAS TUTORÍAS (Placeholder) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Próxima Sesión</Text>
        </View>

        <View style={styles.nextClassCard}>
          <View style={styles.nextClassInfo}>
            <Text style={styles.nextClassSubject}>Programación Orientada a Objetos</Text>
            <Text style={styles.nextClassTime}>Hoy a las 2:00 PM • Aula Virtual</Text>
          </View>
          <TouchableOpacity style={styles.joinButton}>
            <Text style={styles.joinButtonText}>Entrar</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 20 },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginTop: 20, 
    marginBottom: 30 
  },
  welcomeText: { fontSize: 24, fontWeight: 'bold', color: Colors.primary },
  headerSubtitle: { fontSize: 16, color: '#666' },
  menuGrid: { marginBottom: 30 },
  card: { 
    backgroundColor: '#FFF', 
    borderRadius: 15, 
    padding: 20, 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginBottom: 15,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  iconContainer: { padding: 10, borderRadius: 12, marginRight: 15 },
  cardTextContainer: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  cardSubtitle: { fontSize: 13, color: '#888', marginTop: 2 },
  sectionHeader: { marginBottom: 15 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', color: Colors.primary },
  nextClassCard: { 
    backgroundColor: Colors.primary, 
    borderRadius: 15, 
    padding: 20, 
    flexDirection: 'row', 
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  nextClassInfo: { flex: 1 },
  nextClassSubject: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  nextClassTime: { color: Colors.secondary, fontSize: 13, marginTop: 4 },
  joinButton: { backgroundColor: Colors.secondary, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 10 },
  joinButtonText: { color: Colors.primary, fontWeight: 'bold' }
});

export default HomeScreen;