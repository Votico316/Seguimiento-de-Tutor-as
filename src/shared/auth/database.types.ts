// Generado con: npx supabase gen types typescript --local --schema public
// No editar a mano. Refleja supabase/migrations más las propuestas 07 y 08.


export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "alumno": {
                  Row: {
                    "actualizado_en": string,"correo": string | null,"curp": string | null,"domicilio": string | null,"fecha_nacimiento": string | null,"id": string,"matricula": string,"nombre_completo": string,"telefono": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"correo"?: string | null,"curp"?: string | null,"domicilio"?: string | null,"fecha_nacimiento"?: string | null,"id"?: string,"matricula": string,"nombre_completo": string,"telefono"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_en"?: string,"correo"?: string | null,"curp"?: string | null,"domicilio"?: string | null,"fecha_nacimiento"?: string | null,"id"?: string,"matricula"?: string,"nombre_completo"?: string,"telefono"?: string | null,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"alumno_periodo": {
                  Row: {
                    "alumno_id": string,"grupo_periodo_id": string,"id": string,"periodo_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_id": string,"grupo_periodo_id": string,"id"?: string,"periodo_id": string
                  }
                  Update: {
                    "alumno_id"?: string,"grupo_periodo_id"?: string,"id"?: string,"periodo_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "alumno_periodo_alumno_id_fkey"
      columns: ["alumno_id"]
isOneToOne: false
      referencedRelation: "alumno"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alumno_periodo_grupo_fk"
      columns: ["grupo_periodo_id","periodo_id"]
isOneToOne: false
      referencedRelation: "grupo_periodo"
      referencedColumns: ["id","periodo_id"]
    },{
      foreignKeyName: "alumno_periodo_periodo_id_fkey"
      columns: ["periodo_id"]
isOneToOne: false
      referencedRelation: "periodo_academico"
      referencedColumns: ["id"]
    }
                  ]
                },"archivo_ficha": {
                  Row: {
                    "alumno_periodo_id": string,"creado_en": string,"creado_por": string,"id": string,"mime_type": string,"nombre_original": string,"object_key": string,"tamano_bytes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_periodo_id": string,"creado_en"?: string,"creado_por"?: string,"id"?: string,"mime_type": string,"nombre_original": string,"object_key": string,"tamano_bytes": number
                  }
                  Update: {
                    "alumno_periodo_id"?: string,"creado_en"?: string,"creado_por"?: string,"id"?: string,"mime_type"?: string,"nombre_original"?: string,"object_key"?: string,"tamano_bytes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "archivo_ficha_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archivo_ficha_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"asignacion_tutor": {
                  Row: {
                    "grupo_periodo_id": string,"habilitada": boolean,"tutor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "grupo_periodo_id": string,"habilitada"?: boolean,"tutor_id": string
                  }
                  Update: {
                    "grupo_periodo_id"?: string,"habilitada"?: boolean,"tutor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asignacion_tutor_grupo_periodo_id_fkey"
      columns: ["grupo_periodo_id"]
isOneToOne: false
      referencedRelation: "grupo_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignacion_tutor_tutor_id_fkey"
      columns: ["tutor_id"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"atencion": {
                  Row: {
                    "alumno_periodo_id": string,"creada_en": string,"id": string,"motivo": string,"notas_acuerdos": string,"ocurrida_en": string,"operacion_id": string,"tutor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_periodo_id": string,"creada_en"?: string,"id"?: string,"motivo": string,"notas_acuerdos": string,"ocurrida_en": string,"operacion_id": string,"tutor_id"?: string
                  }
                  Update: {
                    "alumno_periodo_id"?: string,"creada_en"?: string,"id"?: string,"motivo"?: string,"notas_acuerdos"?: string,"ocurrida_en"?: string,"operacion_id"?: string,"tutor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "atencion_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "atencion_tutor_id_fkey"
      columns: ["tutor_id"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"canalizacion": {
                  Row: {
                    "alumno_periodo_id": string,"creada_en": string,"estado": string,"fecha": string,"id": string,"motivo": string,"observaciones": string | null,"operacion_id": string,"servicio_codigo": string,"tutor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_periodo_id": string,"creada_en"?: string,"estado"?: string,"fecha": string,"id"?: string,"motivo": string,"observaciones"?: string | null,"operacion_id": string,"servicio_codigo": string,"tutor_id"?: string
                  }
                  Update: {
                    "alumno_periodo_id"?: string,"creada_en"?: string,"estado"?: string,"fecha"?: string,"id"?: string,"motivo"?: string,"observaciones"?: string | null,"operacion_id"?: string,"servicio_codigo"?: string,"tutor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "canalizacion_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "canalizacion_servicio_codigo_fkey"
      columns: ["servicio_codigo"]
isOneToOne: false
      referencedRelation: "servicio_canalizacion"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "canalizacion_tutor_id_fkey"
      columns: ["tutor_id"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"entrevista": {
                  Row: {
                    "alumno_periodo_id": string,"creada_en": string,"diagnostico": string | null,"fecha": string,"id": string,"observaciones": string | null,"operacion_id": string,"respuestas": NonNullable<Json>,"tutor_id": string,"version_cuestionario": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_periodo_id": string,"creada_en"?: string,"diagnostico"?: string | null,"fecha": string,"id"?: string,"observaciones"?: string | null,"operacion_id": string,"respuestas"?: NonNullable<Json>,"tutor_id"?: string,"version_cuestionario": string
                  }
                  Update: {
                    "alumno_periodo_id"?: string,"creada_en"?: string,"diagnostico"?: string | null,"fecha"?: string,"id"?: string,"observaciones"?: string | null,"operacion_id"?: string,"respuestas"?: NonNullable<Json>,"tutor_id"?: string,"version_cuestionario"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entrevista_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrevista_tutor_id_fkey"
      columns: ["tutor_id"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"ficha_identificacion": {
                  Row: {
                    "actualizada_en": string,"actualizada_por": string,"alumno_periodo_id": string,"archivo_id": string | null,"id": string,"promedio_anterior": number | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizada_en"?: string,"actualizada_por"?: string,"alumno_periodo_id": string,"archivo_id"?: string | null,"id"?: string,"promedio_anterior"?: number | null,"version"?: number
                  }
                  Update: {
                    "actualizada_en"?: string,"actualizada_por"?: string,"alumno_periodo_id"?: string,"archivo_id"?: string | null,"id"?: string,"promedio_anterior"?: number | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ficha_archivo_fk"
      columns: ["archivo_id","alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "archivo_ficha"
      referencedColumns: ["id","alumno_periodo_id"]
    },{
      foreignKeyName: "ficha_identificacion_actualizada_por_fkey"
      columns: ["actualizada_por"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ficha_identificacion_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: true
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    }
                  ]
                },"grupo_periodo": {
                  Row: {
                    "carrera": string,"clave_grupo": string,"id": string,"periodo_id": string,"semestre": number
                  }
                  ComputedFields: never
                  Insert: {
                    "carrera": string,"clave_grupo": string,"id"?: string,"periodo_id": string,"semestre": number
                  }
                  Update: {
                    "carrera"?: string,"clave_grupo"?: string,"id"?: string,"periodo_id"?: string,"semestre"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "grupo_periodo_periodo_id_fkey"
      columns: ["periodo_id"]
isOneToOne: false
      referencedRelation: "periodo_academico"
      referencedColumns: ["id"]
    }
                  ]
                },"periodo_academico": {
                  Row: {
                    "clave": string,"fin": string,"id": string,"inicio": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clave": string,"fin": string,"id"?: string,"inicio": string,"nombre": string
                  }
                  Update: {
                    "clave"?: string,"fin"?: string,"id"?: string,"inicio"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"seguimiento": {
                  Row: {
                    "alumno_periodo_id": string,"avance": string,"comentarios": string | null,"creado_en": string,"fecha": string,"id": string,"operacion_id": string,"tutor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno_periodo_id": string,"avance": string,"comentarios"?: string | null,"creado_en"?: string,"fecha": string,"id"?: string,"operacion_id": string,"tutor_id"?: string
                  }
                  Update: {
                    "alumno_periodo_id"?: string,"avance"?: string,"comentarios"?: string | null,"creado_en"?: string,"fecha"?: string,"id"?: string,"operacion_id"?: string,"tutor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seguimiento_alumno_periodo_id_fkey"
      columns: ["alumno_periodo_id"]
isOneToOne: false
      referencedRelation: "alumno_periodo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seguimiento_tutor_id_fkey"
      columns: ["tutor_id"]
isOneToOne: false
      referencedRelation: "tutor"
      referencedColumns: ["id"]
    }
                  ]
                },"servicio_canalizacion": {
                  Row: {
                    "activo": boolean,"codigo": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"nombre": string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tutor": {
                  Row: {
                    "creado_en": string,"habilitado": boolean,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"habilitado"?: boolean,"id": string,"nombre": string
                  }
                  Update: {
                    "creado_en"?: string,"habilitado"?: boolean,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "actividad_tutoria": {
                  Row: {
                    "alumno_periodo_id": string | null,"fecha": string | null,"id": string | null,"tipo": string | null,"tutor_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "guardar_ficha":
{ Args: { "p_alumno_periodo_id": string,"p_correo": string,"p_curp": string,"p_domicilio": string,"p_fecha_nacimiento": string,"p_grupo_periodo_id"?: string,"p_matricula"?: string,"p_nombre_completo": string,"p_nombre_original"?: string,"p_object_key"?: string,"p_promedio_anterior": number,"p_telefono": string,"p_version_alumno": number,"p_version_ficha"?: number }; Returns: {
              "archivo_id": string,"ficha_id": string,"version_alumno": number,"version_ficha": number
            }[]
                           },
"registrar_alumno_ficha":
{ Args: { "p_correo": string,"p_curp": string,"p_domicilio": string,"p_fecha_nacimiento": string,"p_grupo_periodo_id": string,"p_matricula": string,"p_nombre_completo": string,"p_promedio_anterior": number,"p_telefono": string }; Returns: {
              "alumno_existente": boolean,"alumno_id": string,"alumno_periodo_id": string,"ficha_id": string,"version_alumno": number,"version_ficha": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
