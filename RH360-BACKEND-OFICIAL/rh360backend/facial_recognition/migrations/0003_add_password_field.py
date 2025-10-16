from django.db import migrations, models
import django.contrib.auth.hashers

class Migration(migrations.Migration):

    dependencies = [
        ('facial_recognition', '0002_alter_attendancerecord_options_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='employee',
            name='password',
            field=models.CharField(help_text='Hash de la contraseña', max_length=128, null=True, blank=True),
        ),
    ]
