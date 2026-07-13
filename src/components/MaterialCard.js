import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../themes/Colors';

const MaterialCard = ({ nombre, descripcion, url, tutorNombre, fecha }) => {
  
  // Función para abrir el archivo en el navegador
  const handleDownload = () => {
    if (url) {
      Linking.openURL(url).catch((err) => 
        console.error("No se pudo abrir el archivo", err)
      );
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        {/* Icono dinámico: si es PDF se ve rojo, si no, azul UDB */}
        <MaterialCommunityIcons 
          name="file-pdf-box" 
          size={40} 
          color={nombre.includes('.pdf') ? '#D32F2F' : Colors.primary} 
        />
      </View>

      <View style={styles.infoContainer}>
        <Text style={styles.title} numberOfLines={1}>{nombre}</Text>
        <Text style={styles.tutor} numberOfLines={1}>Subido por: {tutorNombre}</Text>
        {descripcion ? (
          <Text style={styles.description} numberOfLines={2}>{descripcion}</Text>
        ) : null}
        <Text style={styles.date}>{new Date(fecha).toLocaleDateString()}</Text>
      </View>

      <TouchableOpacity style={styles.downloadBtn} onPress={handleDownload}>
        <MaterialCommunityIcons name="download" size={24} color={Colors.secondary} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 15,
    marginVertical: 8,
    marginHorizontal: 16,
    alignItems: 'center',
    elevation: 3, // Sombrita para Android
    shadowColor: '#000', // Sombrita para iOS
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  iconContainer: {
    marginRight: 15,
  },
  infoContainer: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  tutor: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  description: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  date: {
    fontSize: 10,
    color: '#999',
    marginTop: 5,
  },
  downloadBtn: {
    backgroundColor: Colors.primary,
    padding: 10,
    borderRadius: 8,
    marginLeft: 10,
  },
});

export default MaterialCard;