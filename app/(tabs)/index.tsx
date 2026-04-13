/**
 * INSTRUCCIONES PARA COMPILAR EN ANDROID (APK):
 * 1. Instala Node.js en tu computadora.
 * 2. En tu terminal ejecuta: npx create-expo-app NothingCleaner
 * 3. Entra a la carpeta: cd NothingCleaner
 * 4. Instala las dependencias necesarias:
 * npx expo install expo-media-library lucide-react-native react-native-gesture-handler react-native-reanimated
 * 5. Reemplaza el contenido de App.js (o app/index.js) con todo este código.
 * 6. Ejecuta "npx expo start -c" para probar limpiando la caché.
 */

import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, Image, TouchableOpacity, 
  Dimensions, Alert, ScrollView, StatusBar 
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
// IMPORTANTE: Importar GestureHandlerRootView para evitar la pantalla blanca
import { PanGestureHandler, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { 
  useSharedValue, useAnimatedStyle, withSpring, 
  useAnimatedGestureHandler, runOnJS, interpolate, Extrapolate 
} from 'react-native-reanimated';
import { Trash2, Check, X } from 'lucide-react-native';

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

  // Lógica de animación de arrastre (Swipe)
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const processSwipe = (direction) => {
    if (photos.length === 0) return;
    const currentPhoto = photos[0];
    const newPhotos = [...photos];
    newPhotos.shift(); 

    if (direction === 'left') {
      setTrashPhotos(prev => [...prev, currentPhoto]);
    }

    setPhotos(newPhotos);
    translateX.value = 0;
    translateY.value = 0;

    if (newPhotos.length === 0) setCurrentView('empty');
  };

  const gestureHandler = useAnimatedGestureHandler({
    onStart: (_, ctx) => {
      ctx.startX = translateX.value;
      ctx.startY = translateY.value;
    },
    onActive: (event, ctx) => {
      translateX.value = ctx.startX + event.translationX;
      translateY.value = ctx.startY + event.translationY;
    },
    onEnd: () => {
      if (translateX.value > SWIPE_THRESHOLD) {
        translateX.value = withSpring(width, {}, () => runOnJS(processSwipe)('right'));
      } else if (translateX.value < -SWIPE_THRESHOLD) {
        translateX.value = withSpring(-width, {}, () => runOnJS(processSwipe)('left'));
      } else {
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-width / 2, 0, width / 2], [-10, 0, 10], Extrapolate.CLAMP);
    return { transform: [{ translateX: translateX.value }, { translateY: translateY.value }, { rotate: `${rotate}deg` }] };
  });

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

  const renderContent = () => {
    if (currentView === 'permission') {
      return (
        <View style={styles.center}>
          <Text style={styles.title}>PERMISO REQUERIDO</Text>
          <Text style={styles.text}>La app necesita acceso a tus fotos para gestionarlas y borrarlas.</Text>
        </View>
      );
    }

    if (currentView === 'trash') {
      return (
        <View style={styles.containerContent}>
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
              <Trash2 color="red" size={20} />
              <Text style={styles.deleteBtnText}>BORRAR DEFINITIVAMENTE</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }

    return (
      <View style={styles.containerContent}>
        <View style={styles.header}>
          <Text style={styles.logo}>NTHNG<Text style={styles.textRed}>/</Text>CLN</Text>
          <TouchableOpacity style={styles.trashIcon} onPress={() => setCurrentView('trash')}>
            <Trash2 color="#fff" size={18} />
            {trashPhotos.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{trashPhotos.length}</Text></View>}
          </TouchableOpacity>
        </View>

        {photos.length > 0 ? (
          <View style={styles.swipeArea}>
            <PanGestureHandler onGestureEvent={gestureHandler}>
              <Animated.View style={[styles.card, cardStyle]}>
                <Image source={{ uri: photos[0].uri }} style={styles.image} />
              </Animated.View>
            </PanGestureHandler>
          </View>
        ) : (
          <View style={styles.center}>
            <Check size={60} color="#fff" />
            <Text style={styles.title}>TODO LIMPIO</Text>
          </View>
        )}
      </View>
    );
  };

  // Es MANDATORIO envolver toda la app en GestureHandlerRootView
  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      {renderContent()}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  containerContent: { flex: 1, backgroundColor: '#000', paddingTop: 40 },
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