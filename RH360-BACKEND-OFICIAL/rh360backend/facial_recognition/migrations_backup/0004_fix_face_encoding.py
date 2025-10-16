from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ('facial_recognition', '0003_merge_20250912_1822'),
    ]

    operations = [
        migrations.AlterField(
            model_name='employee',
            name='face_encoding',
            field=models.TextField(blank=True, null=True),
        ),
    ]