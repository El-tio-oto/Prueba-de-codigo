import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, TouchableOpacity, ActivityIndicator } from 'react-native';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import AvatarPicker from '../../components/AvatarPicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const ProfileScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    getProfile();
  }, []);

  async function getProfile() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (error) throw error;
        setProfile(data);
      }
    } catch (error) {
      Alert.alert('Error', 'No pudimos cargar tu perfil, pa.');
    } finally {
      setLoading(false);
    }
  }

  async function updateAvatar(url) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: url })
        .eq('id', user.id);

      if (error) throw error;
      setProfile({ ...profile, avatar_url: url });
    } catch (error) {
      Alert.alert('Error', 'No se pudo actualizar la foto.');
    }
  }

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (!error) navigation.replace('Login');
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Mi Perfil</Text>
      </View>

      <View style={styles.profileCard}>
        <AvatarPicker
          url={profile?.avatar_url}
          size={120}
          onUpload={(url) => updateAvatar(url)}
        />
        <Text style={styles.userName}>{profile?.nombre} {profile?.apellido}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{profile?.rol?.toUpperCase()}</Text>
        </View>
        <Text style={styles.userEmail}>{profile?.email}</Text>
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>12</Text>
          <Text style={styles.statLabel}>Tutorías</Text>
        </View>
        <View style={[styles.statBox, { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#EEE' }]}>
          <Text style={styles.statNumber}>4.9</Text>
          <Text style={styles.statLabel}>Rating</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>3</Text>
          <Text style={styles.statLabel}>Materias</Text>
        </View>
      </View>

      <View style={styles.menuContainer}>
        <TouchableOpacity style={styles.menuItem}>
          <MaterialCommunityIcons name="cog-outline" size={24} color={Colors.primary} />
          <Text style={styles.menuText}>Configuración de cuenta</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.menuItem} onPress={() => Alert.alert("Udemi", "Versión 1.0.0 - Hecho para la UDB")}>
          <MaterialCommunityIcons name="information-outline" size={24} color={Colors.primary} />
          <Text style={styles.menuText}>Información de la App</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={handleSignOut}>
          <MaterialCommunityIcons name="logout" size={24} color="#D32F2F" />
          <Text style={[styles.menuText, { color: '#D32F2F' }]}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { backgroundColor: Colors.primary, padding: 30, paddingTop: 50, alignItems: 'center' },
  headerTitle: { color: '#FFF', fontSize: 22, fontWeight: 'bold' },
  profileCard: { backgroundColor: '#FFF', marginTop: -30, marginHorizontal: 20, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 4 },
  userName: { fontSize: 20, fontWeight: 'bold', color: '#333', marginTop: 10 },
  roleBadge: { backgroundColor: Colors.secondary, paddingHorizontal: 15, paddingVertical: 5, borderRadius: 15, marginVertical: 8 },
  roleText: { color: Colors.primary, fontWeight: 'bold', fontSize: 12 },
  userEmail: { color: '#666', fontSize: 14 },
  statsContainer: { flexDirection: 'row', backgroundColor: '#FFF', margin: 20, borderRadius: 15, padding: 20, elevation: 2 },
  statBox: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 18, fontWeight: 'bold', color: Colors.primary },
  statLabel: { fontSize: 12, color: '#999' },
  menuContainer: { backgroundColor: '#FFF', marginHorizontal: 20, borderRadius: 15, padding: 10, marginBottom: 30, elevation: 2 },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  menuText: { marginLeft: 15, fontSize: 16, color: '#333' }
});

export default ProfileScreen;