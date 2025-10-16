import os
import cv2
import numpy as np
from ultralytics import YOLO
import base64
from io import BytesIO
from PIL import Image
import logging

logger = logging.getLogger(__name__)

class YOLOFaceVerifier:
    def __init__(self, model_path):
        """
        Inicializa el verificador de rostros YOLO
        
        Args:
            model_path: Ruta al archivo .pt del modelo YOLO entrenado
        """
        self.model = YOLO(model_path)
        logger.info(f"Modelo YOLO cargado desde {model_path}")

    def is_real_face(self, image_data, confidence_threshold=0.3):
        """
        Verifica si la imagen contiene un rostro real (no una foto)
        
        Args:
            image_data: Imagen en base64, bytes o array de numpy
            confidence_threshold: Umbral de confianza (0-1)
            
        Returns:
            bool: True si es un rostro real, False si es una imagen/foto
        """
        try:
            # Convertir la imagen al formato correcto
            if isinstance(image_data, str):
                # Si es base64
                if ',' in image_data:
                    image_data = image_data.split(',', 1)[1]
                image = Image.open(BytesIO(base64.b64decode(image_data)))
                image_np = np.array(image)
                # Convertir de RGB a BGR si es necesario
                if len(image_np.shape) == 3 and image_np.shape[2] == 3:
                    image_np = cv2.cvtColor(image_np, cv2.COLOR_RGB2BGR)
            else:
                # Si ya es un array de numpy
                image_np = image_data

            # Realizar la detección
            results = self.model(image_np, verbose=False)
            
            # Procesar resultados
            for result in results:
                boxes = result.boxes
                for box in boxes:
                    conf = box.conf[0].item()  # Obtener confianza
                    if conf >= confidence_threshold:
                        cls = int(box.cls[0])
                        logger.info(f"Detección: {'REAL' if cls == 1 else 'FAKE'} con confianza: {conf:.2f}")
                        return cls == 1  # True si es real (clase 1)
            
            # Si no se detectó ningún rostro con confianza suficiente
            logger.warning("No se detectó ningún rostro con confianza suficiente")
            return False
            
        except Exception as e:
            logger.error(f"Error en la verificación YOLO: {str(e)}", exc_info=True)
            return False

# Instancia global del verificador
yolo_verifier = None

def init_yolo_verifier():
    """Inicializa el verificador YOLO con la ruta del modelo"""
    global yolo_verifier
    if yolo_verifier is None:
        try:
            model_path = os.path.join(
                os.path.dirname(__file__),
                'models', 'yolo', 'best.pt'
            )
            if os.path.exists(model_path):
                yolo_verifier = YOLOFaceVerifier(model_path)
                return True
            else:
                logger.warning(f"No se encontró el modelo YOLO en {model_path}")
        except Exception as e:
            logger.error(f"Error al inicializar YOLO verifier: {str(e)}")
    return yolo_verifier is not None

def verify_face(image_data):
    """
    Verifica si una imagen contiene un rostro real con protección anti-spoofing
    Usa exactamente la misma lógica que main.py con el modelo train3
    
    Args:
        image_data: Imagen en base64, bytes o array de numpy
        
    Returns:
        dict: {
            'is_real': bool (True si es un rostro real),
            'message': str (mensaje descriptivo),
            'details': dict (información adicional con confidence)
        }
    """
    # Verificar si el verificador YOLO está disponible
    if yolo_verifier is None:
        if not init_yolo_verifier():
            error_msg = "❌ Error: No se pudo cargar el modelo de detección de rostros"
            logger.error(error_msg)
            return {
                'is_real': False,
                'message': error_msg,
                'details': {
                    'error': 'Modelo YOLO no disponible',
                    'is_fake_face': True
                }
            }
    
    try:
        # Convertir la imagen al formato correcto si es necesario
        if isinstance(image_data, str):
            # Si es base64
            if ',' in image_data:
                image_data = image_data.split(',', 1)[1]
            image = Image.open(BytesIO(base64.b64decode(image_data)))
            image_np = np.array(image)
            # Convertir de RGB a BGR si es necesario
            if len(image_np.shape) == 3 and image_np.shape[2] == 3:
                image_np = cv2.cvtColor(image_np, cv2.COLOR_RGB2BGR)
        else:
            # Si ya es un array de numpy
            image_np = image_data
        
        # Verificar si la imagen es válida
        if image_np is None or image_np.size == 0:
            error_msg = "❌ Error: Imagen inválida o vacía"
            logger.warning(error_msg)
            return {
                'is_real': False,
                'message': error_msg,
                'details': {
                    'error': 'Imagen inválida',
                    'is_fake_face': True
                }
            }
        
        # Configuración igual que main.py
        confidence_threshold = 0.3
        classNames = ["fake", "real"]
        
        logger.info(f"🔍 Iniciando detección YOLO con imagen de tamaño: {image_np.shape}")
        
        # Realizar la detección con YOLO (igual que main.py)
        results = yolo_verifier.model(image_np, stream=True, verbose=False)
        
        # Procesar resultados (lógica idéntica a main.py)
        detections_found = 0
        for r in results:
            boxes = r.boxes
            logger.info(f"📦 Boxes detectados: {len(boxes)}")
            
            for box in boxes:
                detections_found += 1
                # Obtener confianza
                conf = float(box.conf[0])
                cls = int(box.cls[0])
                
                logger.info(f"🎯 Detección #{detections_found}: clase={cls}, confianza={conf:.2f}")
                
                # Solo procesar si supera el umbral (igual que main.py: if conf > confidence)
                if conf > confidence_threshold:
                    # Obtener clase
                    class_name = classNames[cls]
                    
                    logger.info(f"✅ Detección válida: {class_name.upper()} con confianza: {int(conf*100)}%")
                    
                    if class_name == 'real':  # Rostro real (clase 1)
                        return {
                            'is_real': True,
                            'message': f'✅ Rostro detectado con IA {int(conf*100)}%',
                            'details': {
                                'detection': 'real_face',
                                'confidence': int(conf*100),
                                'class': class_name,
                                'is_fake_face': False
                            }
                        }
                    else:  # Rostro falso (clase 0)
                        return {
                            'is_real': False,
                            'message': f'⚠️ Imagen detectada con IA {int(conf*100)}%',
                            'details': {
                                'detection': 'fake_face',
                                'confidence': int(conf*100),
                                'class': class_name,
                                'is_fake_face': True,
                                'reason': 'Se detectó una fotografía o pantalla'
                            }
                        }
                else:
                    logger.info(f"⚠️ Detección descartada por baja confianza: {conf:.2f} <= {confidence_threshold}")
        
        # Si no se detectó ningún rostro con confianza suficiente
        warning_msg = f"⚠️ No se detectó ningún rostro (detecciones totales: {detections_found})"
        logger.warning(warning_msg)
        return {
            'is_real': False,
            'message': warning_msg,
            'details': {
                'error': 'No se detectó rostro con confianza > 30%',
                'is_fake_face': True,
                'detections_found': detections_found
            }
        }
        
    except Exception as e:
        error_msg = f"❌ Error al verificar el rostro: {str(e)}"
        logger.error(error_msg, exc_info=True)
        return {
            'is_real': False,
            'message': 'Error en la verificación de seguridad',
            'details': {
                'error': str(e),
                'is_fake_face': True
            }
        }