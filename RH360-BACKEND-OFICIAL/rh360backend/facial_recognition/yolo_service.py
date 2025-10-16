import cv2
import numpy as np
from ultralytics import YOLO
import base64
from io import BytesIO
from PIL import Image
import logging

logger = logging.getLogger(__name__)

class YOLOFaceDetector:
    def __init__(self, model_path):
        """
        Inicializa el detector de rostros YOLO
        
        Args:
            model_path: Ruta al archivo .pt del modelo YOLO entrenado
        """
        self.model = YOLO(model_path)
        self.confidence_threshold = 0.5
        logger.info(f"Modelo YOLO cargado desde {model_path}")

    def detect_real_face(self, image_data):
        """
        Detecta si la imagen contiene un rostro real o falso
        
        Args:
            image_data: Imagen en base64, bytes o array de numpy
            
        Returns:
            dict: {
                'is_real': bool (True si es un rostro real),
                'confidence': float (nivel de confianza),
                'class_id': int (0=fake, 1=real),
                'error': str (opcional, mensaje de error)
            }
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
                    conf = float(box.conf[0])
                    if conf < self.confidence_threshold:
                        continue
                        
                    cls = int(box.cls[0])
                    # Asumiendo que el modelo fue entrenado con las clases: 0=fake, 1=real
                    is_real = (cls == 1)
                    
                    return {
                        'is_real': is_real,
                        'confidence': conf,
                        'class_id': cls,
                        'error': None
                    }
            
            # Si no se detectó ningún rostro con suficiente confianza
            return {
                'is_real': False,
                'confidence': 0,
                'class_id': -1,
                'error': 'No se detectó ningún rostro con suficiente confianza'
            }
            
        except Exception as e:
            logger.error(f"Error en la detección YOLO: {str(e)}")
            return {
                'is_real': False,
                'confidence': 0,
                'class_id': -1,
                'error': f'Error en el procesamiento: {str(e)}'
            }
