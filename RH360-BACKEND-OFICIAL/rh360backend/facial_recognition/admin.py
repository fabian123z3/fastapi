from django.contrib import admin
from django.contrib.auth.hashers import make_password
from django import forms
from .models import Employee, AttendanceRecord

class EmployeeAdminForm(forms.ModelForm):
    password = forms.CharField(
        widget=forms.PasswordInput(render_value=True),
        required=False,
        help_text="Dejar en blanco para no cambiar la contraseña"
    )

    class Meta:
        model = Employee
        fields = '__all__'

@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    form = EmployeeAdminForm
    list_display = ('name', 'employee_id', 'email', 'department', 'position', 'is_active')
    search_fields = ('name', 'employee_id', 'email')
    list_filter = ('department', 'is_active', 'created_at')
    readonly_fields = ('id', 'created_at', 'updated_at')
    ordering = ('name',)
    
    fieldsets = (
        ('Información Básica', {
            'fields': ('name', 'employee_id', 'email', 'password')
        }),
        ('Información Laboral', {
            'fields': ('department', 'position', 'is_active')
        }),
        ('Metadatos', {
            'fields': ('id', 'created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )
    
    def save_model(self, request, obj, form, change):
        # Solo actualizar la contraseña si se proporcionó una nueva
        if form.cleaned_data['password']:
            obj.set_password(form.cleaned_data['password'])
        super().save_model(request, obj, form, change)

@admin.register(AttendanceRecord)
class AttendanceRecordAdmin(admin.ModelAdmin):
    list_display = ('employee', 'attendance_type', 'timestamp', 'location_display', 'is_offline_sync')
    list_filter = ('attendance_type', 'is_offline_sync', 'timestamp')
    search_fields = ('employee__name', 'employee__employee_id', 'address')
    readonly_fields = ('id', 'timestamp')
    date_hierarchy = 'timestamp'
    ordering = ('-timestamp',)
    
    def location_display(self, obj):
        if obj.location_lat and obj.location_lng:
            return f"{obj.location_lat:.6f}, {obj.location_lng:.6f}"
        return "Sin ubicación"
    location_display.short_description = 'Coordenadas'
    
    fieldsets = (
        ('Información de Asistencia', {
            'fields': ('employee', 'attendance_type', 'timestamp')
        }),
        ('Ubicación', {
            'fields': ('location_lat', 'location_lng', 'address')
        }),
        ('Detalles', {
            'fields': ('notes', 'is_offline_sync')
        }),
        ('Metadatos', {
            'fields': ('id',),
            'classes': ('collapse',)
        }),
    )