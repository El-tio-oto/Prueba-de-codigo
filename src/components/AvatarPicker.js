import React, { useState } from 'react';
import { View, Image, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../api/supabase';
import { Colors } from '../themes/Colors';

const AvatarPicker = ({ url, onUpload, size = 150 }) => {
  const [uploading, setUploading] = useState(false);

  async function uploadAvatar() {
    try {
      setUploading(true);

      // 1. Pedir permiso y abrir la galería
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5, // Comprimimos para que no pese mucho en la DB
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const image = result.assets[0];
      
      // 2. Preparar el archivo para Supabase
      const formData = new FormData();
      const fileExt = image.uri.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${fileName}`;

      const response = await fetch(image.uri);
      const blob = await response.blob();

      // 3. Subir al Bucket "avatars"
      const { error: uploadError, data } = await supabase.storage
        .from('avatars')
        .upload(filePath, blob);

      if (uploadError) throw uploadError;

      // 4. Obtener URL Pública
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      onUpload(publicUrl);
      Alert.alert('¡Éxito!', 'Tu foto de perfil se ha actualizado, pa.');

    } catch (error) {
      Alert.alert('Error', 'No pudimos subir tu foto. Intentá de nuevo.');
      console.log(error);
    } finally {
      setUploading(false);
    }
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={uploadAvatar} disabled={uploading}>
        <View style={[styles.avatarContainer, { width: size, height: size, borderRadius: size / 2 }]}>
          {url ? (
            <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} />
          ) : (
            <View style={styles.placeholder}>
              <MaterialCommunityIcons name="camera-plus" size={40} color={Colors.primary} />
            </View>
          )}
          
          {uploading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator color={Colors.secondary} size="large" />
            </View>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 20,
  },
  avatarContainer: {
    backgroundColor: '#E1E1E1',
    borderWidth: 3,
    borderColor: '#003366', // Azul UDB
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default AvatarPicker;