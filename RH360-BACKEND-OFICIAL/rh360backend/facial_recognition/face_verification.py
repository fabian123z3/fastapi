import logging
from .yolo_verification import verify_face as yolo_verify_face
from .face_recognition_utils import FaceRecognitionService as BaseFaceRecognitionService

logger = logging.getLogger(__name__)

class FaceRecognitionService(BaseFaceRecognitionService):
    """
    Extiende el servicio de reconocimiento facial con verificación YOLO
    para detectar rostros reales vs. imágenes/fotos.
    """
    
    def verify_face(self, image_data):
        """
        Verifica un rostro contra los conocidos, incluyendo verificación YOLO
        
        Returns:
            tuple: (result, error) donde:
                - result: dict con los resultados de la verificación
                - error: str con el mensaje de error o None si no hay error
        """
        try:
            # Primero verificamos si es un rostro real usando YOLO
            yolo_result = yolo_verify_face(image_data)
            
            # Verificar si la verificación YOLO falló
            if not yolo_result['is_real']:
                result = {
                    'success': False,
                    'error': '⚠️ Se detectó un posible intento de suplantación (foto o pantalla)',
                    'is_spoofing_attempt': True,
                    'spoofing_details': {
                        'confidence': 1.0 - yolo_result.get('confidence', 0.0),
                        'reason': 'El sistema detectó que se está utilizando una fotografía en lugar de un rostro real',
                        'detection_method': 'YOLO Anti-Spoofing',
                        'is_fake_face': True
                    }
                }
                return result, result['error']
            
            # Si pasó la verificación YOLO, proceder con el reconocimiento facial normal
            return super().verify_face(image_data)
            
        except Exception as e:
            logger.error(f"Error en la verificación facial: {str(e)}", exc_info=True)
            # En caso de error, asumir que podría ser un intento de spoofing
            result = {
                'success': False,
                'error': 'No se pudo completar la verificación de seguridad',
                'is_spoofing_attempt': True,
                'spoofing_details': {
                    'confidence': 0.8,  # Alta probabilidad de ser spoofing si hay error
                    'reason': f'Error durante la verificación de seguridad: {str(e)}',
                    'detection_method': 'Error en verificación',
                    'is_fake_face': True
                }
            }
            return result, result['error']

# Instancia global del servicio de reconocimiento facial
face_service = FaceRecognitionService()
