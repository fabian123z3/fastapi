import face_recognition
import cv2
import numpy as np
import base64
from PIL import Image, ImageEnhance
import io
import logging
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeoutError
from django.core.files.base import ContentFile
import time
import json

from .models import Employee

logger = logging.getLogger(__name__)

class FaceRecognitionService:
    def __init__(self):
        # Configuración básica
        self.tolerance = 0.6  # Tolerancia para comparación de rostros (menor = más estricto)
        self.model = 'hog'  # 'hog' es más rápido, 'cnn' es más preciso pero requiere CUDA
        
        # Diccionario para almacenar los encodings de los empleados
        self.known_face_encodings = []
        self.known_face_employee_ids = []
        
        # Cargar rostros conocidos al iniciar
        self._load_known_faces()

    def _load_known_faces(self):
        """Carga los rostros conocidos de la base de datos"""
        try:
            employees = Employee.objects.filter(has_face_registered=True, face_encoding__isnull=False)
            
            for employee in employees:
                if employee.face_encoding:
                    try:
                        # Convertir el string base64 a bytes
                        face_encoding = np.frombuffer(base64.b64decode(employee.face_encoding), dtype=np.float64)
                        print(employee.name)
                        self.known_face_encodings.append(face_encoding)
                        self.known_face_employee_ids.append(employee.id)
                    except Exception as e:
                        logger.error(f"Error cargando encoding para empleado {employee.id}: {str(e)}")
            
            logger.info(f"Cargados {len(self.known_face_encodings)} rostros de {employees.count()} empleados")
            
        except Exception as e:
            logger.error(f"Error al cargar rostros conocidos: {str(e)}")
    
    def _preprocess_image(self, image_data):
        """Preprocesa la imagen para el reconocimiento"""
        try:
            # Si es un string, verificar si es base64
            if isinstance(image_data, str):
                # Si tiene el prefijo data:image, extraer el base64
                if ',' in image_data:
                    header, encoded = image_data.split(',', 1)
                    image_data = base64.b64decode(encoded)
                else:
                    # Si no tiene prefijo, asumir que es base64 puro
                    image_data = base64.b64decode(image_data)
            
            # Convertir a array de numpy
            image = Image.open(io.BytesIO(image_data))
            image_array = np.array(image)
            
            # Convertir de RGB a BGR (que es lo que usa OpenCV)
            if len(image_array.shape) == 3 and image_array.shape[2] == 3:
                image_array = cv2.cvtColor(image_array, cv2.COLOR_RGB2BGR)
            
            return image_array
                
        except Exception as e:
            logger.error(f"Error en _preprocess_image: {str(e)}")
            raise ValueError(f"No se pudo procesar la imagen: {str(e)}")

    def register_face(self, image_data):
        """Registra un nuevo rostro"""
        try:
            # Preprocesar la imagen
            image_array = self._preprocess_image(image_data)
            
            # Detectar ubicaciones de rostros
            face_locations = face_recognition.face_locations(image_array, model=self.model)
            
            if not face_locations:
                return None, "No se detectó ningún rostro en la imagen"
            
            # Obtener el encoding del primer rostro detectado
            face_encodings = face_recognition.face_encodings(image_array, known_face_locations=[face_locations[0]])
            
            if not face_encodings:
                return None, "No se pudo generar el encoding facial"
            
            # Convertir a base64 para almacenar
            encoding_bytes = base64.b64encode(face_encodings[0].tobytes()).decode('utf-8')
            
            return encoding_bytes, None
            
        except Exception as e:
            return None, f"Error al registrar el rostro: {str(e)}"

    def verify_face(self, image_data):
        """Verifica un rostro contra los conocidos
        
        Returns:
            tuple: (result, error) donde:
                - result: dict con los resultados de la verificación
                - error: str con el mensaje de error o None si no hay error
        """
        try:
            image_array = self._preprocess_image(image_data)
            print(type(image_array))
            # Detectar ubicaciones de rostros
            face_locations = face_recognition.face_locations(image_array, model=self.model)
            
            if not face_locations:
                result = {
                    'success': False,
                    'error': 'No se detectó ningún rostro en la imagen'
                }
                return result, result['error']

            # Obtener el encoding del primer rostro detectado
            face_encodings = face_recognition.face_encodings(
                image_array, 
                known_face_locations=[face_locations[0]]
            )
            
            if not face_encodings:
                result = {
                    'success': False,
                    'error': 'No se pudieron extraer características faciales'
                }
                return result, result['error']
            
            # Comparar con los rostros conocidos
            if not self.known_face_encodings:
                result = {
                    'success': False,
                    'error': 'No hay rostros registrados para comparar'
                }
                return result, result['error']
            
            # Calcular distancias para obtener la mejor coincidencia
            face_distances = face_recognition.face_distance(
                self.known_face_encodings, 
                face_encodings[0]
            )
            
            # Encontrar la mejor coincidencia
            print(face_distances)
            best_match_index = np.argmin(face_distances)
            confidence = 1.0 - face_distances[best_match_index]
            
            # Verificar si la mejor coincidencia está por encima del umbral de tolerancia
            if face_distances[best_match_index] <= self.tolerance:
                employee_id = self.known_face_employee_ids[best_match_index]
                try:
                    employee = Employee.objects.get(id=employee_id, is_active=True)
                    result = {
                        'success': True,
                        'best_match': {
                            'id': employee.id,
                            'name': employee.name,
                            'employee_id': employee.employee_id or str(employee.id),
                            'rut': employee.rut,
                            'department': employee.department or ''
                        },
                        'best_confidence': float(confidence)
                    }
                    return result, None
                except Employee.DoesNotExist:
                    pass
            
            # Si no hay coincidencia o el empleado no existe
            error_msg = 'No se encontró coincidencia con ningún empleado registrado'
            result = {
                'success': False,
                'error': error_msg
            }
            return result, error_msg
                
        except Exception as e:
            error_msg = f'Error al verificar el rostro: {str(e)}'
            logger.error(error_msg)
            result = {
                'success': False,
                'error': error_msg
            }
            return result, error_msg
    
    def is_frontal_face(self, face_landmarks):
        """Verificación de frontalidad básica"""
        try:
            # Si no hay landmarks o faltan ojos, asumir que es frontal (más rápido que verificar)
            if not face_landmarks or 'left_eye' not in face_landmarks or 'right_eye' not in face_landmarks:
                return True
            
            # Usar solo los primeros puntos de cada ojo para mayor velocidad
            left_eye = face_landmarks['left_eye'][0]  # Solo primer punto del ojo izquierdo
            right_eye = face_landmarks['right_eye'][0]  # Solo primer punto del ojo derecho
            
            # Cálculo simplificado de la diferencia vertical entre ojos
            eye_y_diff = abs(left_eye[1] - right_eye[1])
            eye_x_distance = abs(right_eye[0] - left_eye[0])
            
            # Evitar división por cero y verificación rápida
            if eye_x_distance < 1.0:
                return True
            
            # Cálculo rápido de la relación de asimetría con umbral más alto
            return (eye_y_diff / eye_x_distance) < 0.4
            
        except Exception:
            return True  # En caso de error, asumir que es frontal para no bloquear el flujo

    def advanced_face_comparison(self, stored_data, current_encoding, current_landmarks):
        """Comparación facial optimizada para máximo rendimiento"""
        try:
            stored_encodings = stored_data.get('encodings', [])
            
            if not stored_encodings:
                return False, 0.0, "Sin datos de rostro registrados"
            
            # Contadores simplificados para mayor velocidad
            high_quality_matches = 0    # Distancia <= base_tolerance
            
            # Obtener configuraciones una sola vez
            base_tolerance = self.ADVANCED_CONFIG['base_tolerance']
            max_tolerance = self.ADVANCED_CONFIG['max_tolerance']
            
            # Usar solo las primeras 3 codificaciones para acelerar la comparación
            max_encodings = min(3, len(stored_encodings))
            stored_encodings = stored_encodings[:max_encodings]
            
            for stored_enc in stored_encodings:
                if stored_enc is None:
                    continue
                
                # Conversión rápida a numpy array
                stored_enc_array = np.array(stored_enc, dtype=np.float32)
                
                # Cálculo directo de distancia euclidiana (más rápido que face_distance)
                diff = stored_enc_array - current_encoding
                euclidean_dist = np.sqrt(np.sum(diff**2))
                
                # Categorización simplificada
                if euclidean_dist <= base_tolerance:
                    high_quality_matches += 1
                
                # Si encontramos un match de alta calidad, salir temprano
                if high_quality_matches >= 1:
                    break
            
            # Decisión rápida basada en coincidencias de alta calidad
            if high_quality_matches > 0:
                return True, 0.9, "Coincidencia de alta calidad"
            
            # Si no hay coincidencias de alta calidad, rechazar rápidamente
            return False, 0.4, "No se encontraron coincidencias de alta calidad"
            
        except Exception as e:
            logger.warning(f"Error en comparación facial: {str(e)}")
            return False, 0.0, f"Error en el proceso de comparación: {str(e)}"

    def enhance_image_quality(self, image):
        """Mejoras de imagen optimizadas para máximo rendimiento"""
        try:
            # Convertir a array solo una vez
            img_array = np.array(image)
            enhanced_versions = [image]  # Incluir la imagen original
            
            # 1. Mejora CLAHE (solo una configuración optimizada)
            try:
                lab = cv2.cvtColor(img_array, cv2.COLOR_RGB2LAB)
                clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
                l_channel = clahe.apply(lab[:,:,0])
                enhanced_lab = np.stack([l_channel, lab[:,:,1], lab[:,:,2]], axis=2)
                enhanced_versions.append(Image.fromarray(cv2.cvtColor(enhanced_lab, cv2.COLOR_LAB2RGB)))
            except Exception as e:
                logger.debug(f"Error en CLAHE: {str(e)}")
            
            # 2. Ajuste gamma (solo una versión más clara)
            try:
                gamma = 0.8  # Solo versión más clara
                table = np.array([((i / 255.0) ** (1.0/gamma)) * 255 
                                  for i in range(256)]).astype("uint8")
                gamma_corrected = cv2.LUT(img_array, table)
                enhanced_versions.append(Image.fromarray(gamma_corrected))
            except Exception as e:
                logger.debug(f"Error en ajuste gamma: {str(e)}")
            
            # 3. Mejora de contraste (solo una versión)
            try:
                enhancer = ImageEnhance.Contrast(image)
                enhanced_versions.append(enhancer.enhance(1.2))
            except Exception as e:
                logger.debug(f"Error en mejora de contraste: {str(e)}")
            
            # Limitar a 3 versiones para máximo rendimiento
            return enhanced_versions[:3]
            
        except Exception as e:
            logger.warning(f"Error mejorando imagen: {str(e)}")
            return [image]

    def create_environmental_adaptations(self, image_array, face_location):
        """Adaptaciones ambientales optimizadas para rendimiento"""
        try:
            # Solo dos condiciones de iluminación para mejor rendimiento
            lighting_conditions = [
                {'brightness': 0.85, 'contrast': 1.1, 'name': 'standard'},  # Condición estándar
                {'brightness': 1.1, 'contrast': 0.95, 'name': 'bright'}     # Condición brillante
            ]
            
            # Convertir a PIL una sola vez
            image = Image.fromarray(image_array)
            adaptations = []
            
            for condition in lighting_conditions:
                try:
                    # Aplicar ajustes de brillo/contraste en una sola operación
                    brightness = ImageEnhance.Brightness(image)
                    contrast = ImageEnhance.Contrast(brightness.enhance(condition['brightness']))
                    adapted = contrast.enhance(condition['contrast'])
                    
                    # Convertir a array y extraer codificación facial
                    adapted_array = np.array(adapted)
                    encodings = face_recognition.face_encodings(
                        adapted_array, 
                        [face_location], 
                        num_jitters=0,  # Sin jitter para mayor velocidad
                        model="small"   # Usar modelo pequeño para mayor velocidad
                    )
                    
                    if encodings:
                        adaptations.append({
                            'encoding': encodings[0],
                            'condition': condition['name']
                        })
                        
                        # Limitar a 2 adaptaciones como máximo
                        if len(adaptations) >= 2:
                            break
                        
                except Exception as e:
                    logger.debug(f"Error en adaptación {condition['name']}: {str(e)}")
                    continue
            
            return adaptations
            
        except Exception as e:
            logger.warning(f"Error en create_environmental_adaptations: {str(e)}")
            return []

    def extract_detailed_landmarks(self, image_array):
        """Extracción optimizada de landmarks con validación mínima"""
        try:
            # Reducir tamaño de la imagen para procesamiento más rápido
            h, w = image_array.shape[:2]
            if max(h, w) > 800:  # Redimensionar si es muy grande
                scale = 800.0 / max(h, w)
                new_size = (int(w * scale), int(h * scale))
                small_img = cv2.resize(image_array, new_size)
            else:
                small_img = image_array
            
            # Extraer landmarks (más rápido en imágenes más pequeñas)
            face_landmarks_list = face_recognition.face_landmarks(small_img)
            
            if not face_landmarks_list:
                return None
            
            landmarks = face_landmarks_list[0]
            
            # Validación mínima de landmarks críticos
            if not all(feature in landmarks and len(landmarks[feature]) > 0 
                    for feature in ['left_eye', 'right_eye', 'nose_bridge']):
                return None
            
            # Extraer solo los puntos esenciales para ahorrar espacio
            essential_features = ['left_eye', 'right_eye', 'nose_bridge', 'nose_tip']
            points_vector = []
            
            for feature in essential_features:
                if feature in landmarks:
                    points_vector.extend([point for point in landmarks[feature]])
            
            # Validar que tenemos suficientes puntos
            if len(points_vector) < 20:  # Mínimo absoluto de puntos
                return None
            
            # Convertir a array numpy una sola vez
            points_array = np.array(points_vector, dtype=np.float32)
            
            # Si redimensionamos, escalar los puntos de vuelta a la resolución original
            if max(h, w) > 800:
                points_array *= (1.0 / scale)
            
            return {
                'points_vector': points_array.flatten(),
                'raw_landmarks': {k: v for k, v in landmarks.items() if k in essential_features}
            }
            
        except Exception as e:
            logger.debug(f"Error en extract_detailed_landmarks: {str(e)}")
            return None

    def process_advanced_registration(self, photos_base64):
        """Proceso de registro optimizado para 5 fotos"""
        all_encodings = []
        all_landmarks = []
        all_environmental_adaptations = []
        failed_reasons = []
        
        # Configuración de procesamiento
        MAX_IMAGE_SIZE = 480  # Reducido para mayor velocidad
        MIN_QUALITY = 0.1     # Umbral de calidad mínimo muy bajo
        
        for idx, photo_base64 in enumerate(photos_base64):
            try:
                # Decodificar imagen
                if ',' in photo_base64:
                    photo_base64 = photo_base64.split(',')[1]
                
                image_data = base64.b64decode(photo_base64)
                image = Image.open(io.BytesIO(image_data))
                
                # Convertir a RGB si es necesario
                if image.mode != 'RGB':
                    image = image.convert('RGB')
                
                # Redimensionar si es muy grande
                if max(image.width, image.height) > MAX_IMAGE_SIZE:
                    image.thumbnail((MAX_IMAGE_SIZE, MAX_IMAGE_SIZE), Image.Resampling.LANCZOS)
                
                image_array = np.array(image)
                
                # Verificación de calidad rápida
                quality_info = self.detect_image_quality(image_array)
                if quality_info['overall_quality'] < MIN_QUALITY:
                    failed_reasons.append(f"Foto {idx+1}: Calidad insuficiente")
                    all_encodings.append(None)
                    all_landmarks.append(None)
                    all_environmental_adaptations.append([])
                    continue
                
                # Detección de rostro (solo HOG para velocidad)
                face_locations = face_recognition.face_locations(
                    image_array,
                    number_of_times_to_upsample=0,  # Sin upsampling para mayor velocidad
                    model="hog"
                )

                if not face_locations:
                    failed_reasons.append(f"Foto {idx+1}: No se detectó rostro")
                    all_encodings.append(None)
                    all_landmarks.append(None)
                    all_environmental_adaptations.append([])
                    continue
                    
                # Tomar solo el rostro más grande
                face_location = max(face_locations, key=lambda rect: (rect[2] - rect[0]) * (rect[1] - rect[3]))
                
                try:
                    # Extraer codificación facial (usando modelo pequeño para mayor velocidad)
                    encodings = face_recognition.face_encodings(
                        image_array,
                        known_face_locations=[face_location],
                        num_jitters=1,  # Reducido de 5 a 1 para mayor velocidad
                        model="small"  # Modelo más rápido
                    )
                    
                    if not encodings:
                        raise Exception("No se pudo extraer codificación")
                    
                    # Extraer landmarks
                    landmarks = self.extract_detailed_landmarks(image_array)
                    
                    # Crear adaptaciones ambientales (solo si la imagen es buena)
                    if quality_info['overall_quality'] > 0.5:
                        adaptations = self.create_environmental_adaptations(image_array, face_location)
                    else:
                        adaptations = []
                    
                    # Guardar resultados asegurando que sean serializables
                    encoding_list = encodings[0].tolist()
                    landmarks_list = landmarks['points_vector'].tolist() if landmarks else None
                    
                    # Asegurar que las adaptaciones sean serializables
                    serializable_adaptations = []
                    for adapt in adaptations:
                        if isinstance(adapt, dict):
                            # Si es un diccionario, asegurar que los valores sean serializables
                            serializable_adapt = {}
                            for k, v in adapt.items():
                                if isinstance(v, np.ndarray):
                                    serializable_adapt[k] = v.tolist()
                                else:
                                    serializable_adapt[k] = v
                            serializable_adaptations.append(serializable_adapt)
                        elif isinstance(adapt, (list, tuple)):
                            # Si es una lista o tupla, convertir cada elemento a lista si es necesario
                            serializable_adapt = []
                            for item in adapt:
                                if isinstance(item, np.ndarray):
                                    serializable_adapt.append(item.tolist())
                                else:
                                    serializable_adapt.append(item)
                            serializable_adaptations.append(serializable_adapt)
                        else:
                            serializable_adaptations.append(adapt)
                    
                    all_encodings.append(encoding_list)
                    all_landmarks.append(landmarks_list)
                    all_environmental_adaptations.append(serializable_adaptations)
                        
                except Exception as e:
                    failed_reasons.append(f"Foto {idx+1}: Error en procesamiento - {str(e)}")
                    all_encodings.append(None)
                    all_landmarks.append(None)
                    all_environmental_adaptations.append([])
                
            except Exception as e:
                failed_reasons.append(f"Foto {idx+1}: Error general - {str(e)}")
                # El manejo de errores ya está en el bloque try-except superior
                pass


        # Validación final más permisiva
        valid_encodings = []
        valid_landmarks = []
        valid_adaptations = []
        
        # Asegurar que los datos sean serializables
        for enc in all_encodings:
            if enc is not None:
                if isinstance(enc, np.ndarray):
                    valid_encodings.append(enc.tolist())
                else:
                    valid_encodings.append(enc)
        
        for lm in all_landmarks:
            if lm is not None:
                if isinstance(lm, np.ndarray):
                    valid_landmarks.append(lm.tolist())
                else:
                    valid_landmarks.append(lm)
        
        for adapt in all_environmental_adaptations:
            if adapt and len(adapt) > 0:
                if isinstance(adapt, (list, tuple)):
                    serialized_adapt = []
                    for item in adapt:
                        if isinstance(item, np.ndarray):
                            serialized_adapt.append(item.tolist())
                        else:
                            serialized_adapt.append(item)
                    valid_adaptations.append(serialized_adapt)
                else:
                    valid_adaptations.append(adapt)
        
        # Calcular calidad promedio basada en las fotos válidas
        # Usar un valor predeterminado de 0.8 para fotos válidas ya que pasaron el filtro de calidad
        average_quality = 0.8 if valid_encodings else 0.0
        
        # Métricas de rendimiento eliminadas según solicitud del usuario
        
        # Requisito mínimo más flexible: al menos 2 de 5 fotos
        min_required = 2  # Reducido para mayor flexibilidad
        
        if len(valid_encodings) < min_required:
            return {
                'success': False,
                'error': f"Se necesitan al menos {min_required} fotos válidas. Obtenidas: {len(valid_encodings)}",
                'encodings': [], 
                'landmarks': [], 
                'environmental_adaptations': [],
                'valid_photos': len(valid_encodings), 
                'total_photos': len(photos_base64),
                'failed_reasons': failed_reasons, 
                'average_quality': average_quality
            }

        return {
            'success': True,
            'encodings': valid_encodings,
            'landmarks': valid_landmarks,
            'environmental_adaptations': valid_adaptations,
            'valid_photos': len(valid_encodings),
            'total_photos': len(photos_base64),
            'failed_reasons': failed_reasons,
            'average_quality': average_quality
        }

    def advanced_verify(self, photo_base64):
        """Verificación con tiempo de espera fijo de 7 segundos
        
        Returns:
            tuple: (result, error) donde:
                - result: dict con los resultados de la verificación
                - error: str con el mensaje de error o None si no hay error
        """
        def verify_process():
            start_time = time.time()
            result = None
            
            try:
                logger.info("Iniciando proceso de verificación facial...")
                
                # Procesar la imagen de entrada
                if ',' in photo_base64:
                    photo_data = photo_base64.split(',')[1]
                else:
                    photo_data = photo_base64
                    
                image_data = base64.b64decode(photo_data)
                nparr = np.frombuffer(image_data, np.uint8)
                image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                
                if image is None:
                    raise ValueError("No se pudo decodificar la imagen")
                
                # Convertir de BGR a RGB
                image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                
                # Detectar rostros
                face_locations = face_recognition.face_locations(image)
                
                if not face_locations:
                    result = {
                        'success': False,
                        'error': 'No se detectó ningún rostro en la imagen'
                    }
                    return result, result['error']
                
                # Tomar el primer rostro detectado
                face_location = face_locations[0]
                
                # Extraer características faciales
                face_encodings = face_recognition.face_encodings(
                    image, 
                    [face_location],
                    num_jitters=1,
                    model="small"
                )
                
                if not face_encodings:
                    result = {
                        'success': False,
                        'error': 'No se pudieron extraer características faciales'
                    }
                    return result, result['error']
                    
                current_encoding = face_encodings[0]
                
                # Obtener todos los empleados con registro facial
                employees = list(Employee.objects.filter(
                    is_active=True,
                    has_face_registered=True
                ).select_related())
                
                # Variables para resultados
                best_match = None
                best_confidence = 0
                
                # Hacer la comparación con todos los empleados
                for employee in employees:
                    try:
                        if not employee.face_encoding:
                            continue
                            
                        # Cargar los datos faciales almacenados
                        stored_data = json.loads(employee.face_encoding)
                        
                        # Realizar la comparación
                        is_match, confidence, _ = self.advanced_face_comparison(
                            stored_data,
                            current_encoding,
                            None  # No usar landmarks para mayor velocidad
                        )
                        
                        if is_match and confidence > best_confidence:
                            best_confidence = confidence
                            best_match = {
                                'id': employee.id,
                                'name': employee.name,
                                'employee_id': employee.employee_id,
                                'rut': employee.rut,
                                'department': employee.department,
                            }
                            
                    except Exception as e:
                        logger.error(f"Error comparando con empleado {employee.id if employee else 'unknown'}: {e}")
                        continue
                
                # Verificar si se encontró una coincidencia con suficiente confianza
                if best_match and best_confidence >= self.ADVANCED_CONFIG['min_confidence']:
                    result = {
                        'success': True,
                        'best_match': best_match,
                        'best_confidence': best_confidence,
                    }
                    return result, None
                else:
                    error_msg = 'No se encontró coincidencia con suficiente confianza'
                    result = {
                        'success': False,
                        'error': error_msg
                    }
                    return result, error_msg
                
            except Exception as e:
                error_msg = f'Error en el procesamiento: {str(e)}'
                logger.error(error_msg)
                result = {
                    'success': False,
                    'error': error_msg
                }
                return result, error_msg
                
            finally:
                # Asegurarse de que siempre se espere al menos 7 segundos
                elapsed = time.time() - start_time
                if elapsed < 7.0:
                    time_to_wait = 7.0 - elapsed
                    logger.info(f"Esperando {time_to_wait:.2f} segundos restantes...")
                    time.sleep(time_to_wait)
                
                if result is not None:
                    result['elapsed_time'] = time.time() - start_time
        
        # Ejecutar el proceso de verificación
        logger.info("Iniciando verificación con tiempo fijo de 7 segundos...")
        
        # Ejecutar en un hilo con timeout extendido
        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(verify_process)
            
            try:
                # Esperar hasta 10 segundos (7 + margen)
                result, error = future.result(timeout=10.0)
                
                # Asegurar que el tiempo total sea de al menos 7 segundos
                if 'elapsed_time' not in result:
                    result['elapsed_time'] = 7.0
                
                logger.info(f"Verificación completada en {result.get('elapsed_time', 0):.2f} segundos")
                return result, error
                
            except TimeoutError:
                future.cancel()
                logger.warning("Tiempo de verificación agotado (10 segundos)")
                result = {
                    'success': False,
                    'error': 'Tiempo de verificación agotado',
                    'elapsed_time': 10.0
                }
                return result, result['error']
