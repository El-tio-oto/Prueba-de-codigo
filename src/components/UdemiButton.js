import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Colors } from '../themes/Colors';

const UdemiButton = ({ title, onPress, loading = false, variant = 'primary', style }) => {
  
  // Definimos si el botón será azul (primary) o amarillo (secondary)
  const isPrimary = variant === 'primary';

  return (
    <TouchableOpacity 
      style={[
        styles.button, 
        isPrimary ? styles.btnPrimary : styles.btnSecondary,
        loading && styles.btnDisabled,
        style
      ]} 
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? "#FFF" : Colors.primary} />
      ) : (
        <Text style={[
          styles.text, 
          { color: isPrimary ? "#FFF" : Colors.primary }
        ]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 55,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 10,
    width: '100%',
    // Sombrita para que resalte
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  btnPrimary: {
    backgroundColor: Colors.primary, // Azul UDB
  },
  btnSecondary: {
    backgroundColor: Colors.secondary, // Amarillo UDB
  },
  btnDisabled: {
    opacity: 0.6,
  },
  text: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
});

export default UdemiButton;