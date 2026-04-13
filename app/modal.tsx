/**
 * INSTRUCCIONES PARA COMPILAR EN ANDROID (APK):
 * 1. Instala Node.js en tu computadora.
 * 2. En tu terminal ejecuta: npx create-expo-app NothingCleaner
 * 3. Entra a la carpeta: cd NothingCleaner
 * 4. Instala la librería de la galería:
 * npx expo install expo-media-library
 * 5. Reemplaza el contenido de App.js (o app/index.js) con todo este código.
 * 6. Ejecuta "npx expo start -c" para probar limpiando la caché.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, Text, View, Image, TouchableOpacity, 
  Dimensions, Alert, ScrollView, StatusBar, 
  Animated, PanResponder 
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
// Usamos los íconos que ya vienen integrados en Expo por defecto
import { Feather } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');
const SWIPE_THRESHOLD = width * 0.3; 

export default function App() {
  const [hasPermission, setHasPermission] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [trashPhotos, setTrashPhotos] = useState([]);
  const [currentView, setCurrentView] = useState('loading'); 

  // 1. SOLICITAR PERMISOS AUTOMÁTICAMENTE AL ABRIR LA APP
  useEffect(() => {
    (async () => {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      setHasPermission(status === 'granted');
      if (status === 'granted') {
        loadGalleryPhotos();
      } else {
        setCurrentView('permission');
      }
    })();
  }, []);

  // 2. LEER LA GALERÍA DEL CELULAR DIRECTAMENTE
  const loadGalleryPhotos = async () => {
    setCurrentView('loading');
    try {
      // Traer las últimas 100 fotos de la galería
      const media = await MediaLibrary.getAssetsAsync({
        mediaType: 'photo',
        first: 100,
        sortBy: [[MediaLibrary.SortBy.creationTime, false]],
      });
      
      if (media.assets.length > 0) {
        setPhotos(media.assets);
        setCurrentView('swipe');
      } else {
        setCurrentView('empty');
      }
    } catch (error) {
      Alert.alert("Error", "No se pudo acceder a la galería.");
      setCurrentView('empty');
    }
  };

  // --- LÓGICA NATIVA DE ANIMACIÓN Y ARRASTRE (Sin librerías externas) ---
  const position = useRef(new Animated.ValueXY()).current;

  const processSwipe = (direction) => {
    setPhotos(prevPhotos => {
      if (prevPhotos.length === 0) return prevPhotos;
      
      const currentPhoto = prevPhotos[0];
      const newPhotos = [...prevPhotos];
      newPhotos.shift(); // Quitar la primera foto

      if (direction === 'left') {
        setTrashPhotos(prevTrash => [...prevTrash, currentPhoto]);
      }

      if (newPhotos.length === 0) {
        setCurrentView('empty');
      }

      return newPhotos;
    });

    // Resetear posición de la tarjeta para la siguiente foto
    position.setValue({ x: 0, y: 0 });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (evt, gestureState) => {
        position.setValue({ x: gestureState.dx, y: gestureState.dy });
      },
      onPanResponderRelease: (evt, gestureState) => {
        if (gestureState.dx > SWIPE_THRESHOLD) {
          // Swipe a la Derecha (Guardar)
          Animated.timing(position, {
            toValue: { x: width * 1.5, y: gestureState.dy },
            duration: 250,
            useNativeDriver: false,
          }).start(() => processSwipe('right'));
        } else if (gestureState.dx < -SWIPE_THRESHOLD) {
          // Swipe a la Izquierda (Borrar)
          Animated.timing(position, {
            toValue: { x: -width * 1.5, y: gestureState.dy },
            duration: 250,
            useNativeDriver: false,
          }).start(() => processSwipe('left'));
        } else {
          // Volver al centro si no se arrastró lo suficiente
          Animated.spring(position, {
            toValue: { x: 0, y: 0 },
            friction: 4,
            useNativeDriver: false,
          }).start();
        }
      }
    })
  ).current;

  const getCardStyle = () => {
    const rotate = position.x.interpolate({
      inputRange: [-width / 2, 0, width / 2],
      outputRange: ['-10deg', '0deg', '10deg'],
      extrapolate: 'clamp'
    });

    return {
      transform: [
        { translateX: position.x },
        { translateY: position.y },
        { rotate: rotate }
      ]
    };
  };

  // 3. ELIMINACIÓN REAL DE LOS ARCHIVOS DEL DISPOSITIVO
  const executeRealDeletion = async () => {
    if (trashPhotos.length === 0) return;

    Alert.alert(
      "Confirmación de Borrado",
      `¿Eliminar permanentemente ${trashPhotos.length} fotos de tu dispositivo?`,
      [
        { text: "Cancelar", style: "cancel" },
        { 
          text: "ELIMINAR", 
          style: "destructive",
          onPress: async () => {
            try {
              const idsToDelete = trashPhotos.map(photo => photo.id);
              // Esta línea solicita a Android eliminar los archivos físicos
              const deleted = await MediaLibrary.deleteAssetsAsync(idsToDelete);
              
              if (deleted) {
                setTrashPhotos([]);
                Alert.alert("Listo", "Las fotos han sido borradas de tu galería.");
                if (photos.length === 0) setCurrentView('empty');
                else setCurrentView('swipe');
              }
            } catch (error) {
              Alert.alert("Error", "Ocurrió un problema al intentar borrar las fotos.");
            }
          }
        }
      ]
    );
  };

  // --- RENDERIZADO DE LA INTERFAZ ESTILO NOTHING ---

  if (currentView === 'permission') {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.title}>PERMISO REQUERIDO</Text>
        <Text style={styles.text}>La app necesita acceso a tus fotos para gestionarlas y borrarlas.</Text>
      </View>
    );
  }

  if (currentView === 'trash') {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setCurrentView(photos.length > 0 ? 'swipe' : 'empty')}>
            <Text style={styles.textWhite}>{'< VOLVER'}</Text>
          </TouchableOpacity>
          <Text style={styles.textRed}>{trashPhotos.length} A BORRAR</Text>
        </View>
        <ScrollView contentContainerStyle={styles.grid}>
          {trashPhotos.map((item) => (
            <Image key={item.id} source={{ uri: item.uri }} style={styles.thumb} />
          ))}
        </ScrollView>
        {trashPhotos.length > 0 && (
          <TouchableOpacity style={styles.deleteBtn} onPress={executeRealDeletion}>
            <Feather name="trash-2" color="red" size={20} />
            <Text style={styles.deleteBtnText}>BORRAR DEFINITIVAMENTE</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <View style={styles.header}>
        <Text style={styles.logo}>NTHNG<Text style={styles.textRed}>/</Text>CLN</Text>
        <TouchableOpacity style={styles.trashIcon} onPress={() => setCurrentView('trash')}>
          <Feather name="trash-2" color="#fff" size={18} />
          {trashPhotos.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{trashPhotos.length}</Text></View>}
        </TouchableOpacity>
      </View>

      {photos.length > 0 ? (
        <View style={styles.swipeArea}>
          <Animated.View 
            {...panResponder.panHandlers}
            style={[styles.card, getCardStyle()]}
          >
            <Image source={{ uri: photos[0].uri }} style={styles.image} />
          </Animated.View>
        </View>
      ) : (
        <View style={styles.center}>
          <Feather name="check" size={60} color="#fff" />
          <Text style={styles.title}>TODO LIMPIO</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', paddingTop: 40 },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderColor: '#333' },
  logo: { color: '#fff', fontSize: 20, fontWeight: 'bold', letterSpacing: 2, fontFamily: 'monospace' },
  textWhite: { color: '#fff', fontFamily: 'monospace' },
  textRed: { color: 'red', fontFamily: 'monospace' },
  text: { color: '#888', textAlign: 'center', marginTop: 10, fontFamily: 'monospace', paddingHorizontal: 20 },
  title: { color: '#fff', fontSize: 24, fontWeight: 'bold', fontFamily: 'monospace', marginTop: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, paddingTop: 40 },
  swipeArea: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { width: width * 0.85, height: height * 0.6, borderWidth: 1, borderColor: '#fff', backgroundColor: '#111' },
  image: { width: '100%', height: '100%', resizeMode: 'cover' },
  trashIcon: { padding: 5, position: 'relative' },
  badge: { position: 'absolute', top: -5, right: -5, backgroundColor: 'red', borderRadius: 10, width: 18, height: 18, justifyContent: 'center', alignItems: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 5 },
  thumb: { width: (width/3)-10, height: (width/3)-10, margin: 5, opacity: 0.5 },
  deleteBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', padding: 20, borderTopWidth: 1, borderColor: '#333', backgroundColor: '#111' },
  deleteBtnText: { color: 'red', fontWeight: 'bold', marginLeft: 10, letterSpacing: 1, fontFamily: 'monospace' }
});