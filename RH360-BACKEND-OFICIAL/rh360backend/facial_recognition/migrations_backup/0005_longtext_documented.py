from django.db import migrations

class Migration(migrations.Migration):
    dependencies = [
        ('facial_recognition', '0004_fix_face_encoding'),
    ]

    operations = [
        # Campo face_encoding ya está como LONGTEXT en la BD
        # Esta migración solo documenta el estado actual
    ]