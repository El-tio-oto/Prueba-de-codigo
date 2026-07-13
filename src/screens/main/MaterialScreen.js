import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import MaterialCard from '../../components/MaterialCard';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const MaterialScreen = ({ navigation }) => {
  const [materiales, setMateriales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState('alumno');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      // 1. Obtener el rol del bicho
      const { data: profile } = await supabase
        .from('profiles')
        .select('rol')
        .eq('id', user.id)
        .single();
      
      setUserRole(profile.rol);

      // 2. Traer los materiales (Lógica según rol)
      let query = supabase
        .from('material_apoyo')
        .select(`
          *,
          tutor:tutor_id (nombre, apellido)
        `);

      if (profile.rol === 'alumno') {
        // El alumno solo ve lo que tiene permiso
        const { data: permisos } = await supabase
          .from('material_permisos')
          .select('material_id')
          .eq('alumno_id', user.id);
        
        const ids = permisos.map(p => p.material_id);
        query = query.in('id', ids);
      } else {
        // El tutor ve lo que él mismo subió
        query = query.eq('tutor_id', user.id);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;
      setMateriales(data || []);

    } catch (error) {
      console.log("Error materiales:", error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Biblioteca Udemi</Text>
        <Text style={styles.headerSubtitle}>Material de apoyo académico</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={materiales}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <MaterialCard
              nombre={item.nombre_archivo}
              descripcion={item.descripcion}
              url={item.archivo_url}
              tutorNombre={`${item.tutor.nombre} ${item.tutor.apellido}`}
              fecha={item.created_at}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="file-search-outline" size={80} color="#DDD" />
              <Text style={styles.emptyText}>No hay materiales compartidos todavía, pa.</Text>
            </View>
          }
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}

      {/* Botón flotante solo para Tutores para subir material */}
      {userRole === 'tutor' && (
        <TouchableOpacity 
          style={styles.fab}
          onPress={() => Alert.alert("Próximamente", "Aquí abriremos el selector de archivos, pa.")}
        >
          <MaterialCommunityIcons name="plus" size={30} color="#FFF" />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  header: { 
    backgroundColor: Colors.primary, 
    padding: 25, 
    paddingTop: 50, 
    borderBottomLeftRadius: 30, 
    borderBottomRightRadius: 30 
  },
  headerTitle: { color: '#FFF', fontSize: 24, fontWeight: 'bold' },
  headerSubtitle: { color: Colors.secondary, fontSize: 14, marginTop: 5 },
  emptyContainer: { alignItems: 'center', marginTop: 100, paddingHorizontal: 40 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 10, fontSize: 16 },
  fab: {
    position: 'absolute',
    bottom: 30,
    right: 30,
    backgroundColor: Colors.primary,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  }
});

export default MaterialScreen;