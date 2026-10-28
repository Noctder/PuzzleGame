# -*- coding: utf-8 -*-
"""Genera src/games/ahorcadoWords.ts con un banco amplio de palabras en español."""
from pathlib import Path

CATS = {
    "Animal": [
        "PERRO", "GATO", "CABALLO", "ELEFANTE", "TIGRE", "LEON", "JIRAFA", "CEBRA",
        "OSO", "LOBO", "ZORRO", "CONEJO", "RATON", "BALLENA", "DELFIN", "TIBURON",
        "AGUILA", "PALOMA", "BUHO", "SERPIENTE", "COCODRILO", "TORTUGA", "RANA",
        "MARIPOSA", "ABEJA", "HORMIGA", "ARANA", "CAMELLO", "PINGUINO", "KOALA",
        "PANDA", "CANGURO", "HIPOPOTAMO", "RINOCERONTE", "BUFALO", "CIERVO",
        "ARDILLA", "HAMSTER", "LORO", "CANARIO", "PULPO", "CANGREJO", "LANGOSTA",
        "MEDUSA", "FOCA", "MORSA", "NUTRIA", "MAPACHE", "TEJON", "ERIZO",
        "MURCIELAGO", "IGUANA", "CAMALEON", "SALAMANDRA", "TRUCHA", "SALMON",
        "ATUN", "SARDINA", "GORILA", "CHIMPANCE", "ORANGUTAN", "FLAMENCO",
        "PELICANO", "CUERVO", "GAVILAN", "HALCON", "CONDOR", "AVUTARDA",
    ],
    "Comida": [
        "MANZANA", "PLATANO", "NARANJA", "FRESA", "SANDIA", "MELON", "PIZZA",
        "HAMBURGUESA", "TACO", "QUESADILLA", "TORTILLA", "ARROZ", "FRIJOL",
        "ENSALADA", "QUESO", "LECHE", "HUEVO", "POLLO", "CARNE", "PESCADO",
        "CAMARON", "CHOCOLATE", "GALLETA", "PASTEL", "HELADO", "CAFE", "JUGO",
        "LIMON", "TOMATE", "CEBOLLA", "PAPA", "ZANAHORIA", "BROCOLI", "ESPINACA",
        "MAIZ", "CHILE", "AGUACATE", "MANGO", "PAPAYA", "COCO", "NUEZ",
        "ALMENDRA", "MIEL", "AZUCAR", "PIMIENTA", "ACEITE", "CERVEZA", "YOGUR",
        "MANTEQUILLA", "MERMELADA", "CHICLE", "PALOMITAS", "NACHOS", "SUSHI",
        "PASTA", "LASANA", "RAVIOLI", "CROISSANT", "DONA", "CHURRO", "TAMAL",
        "POZOLE", "MOLE", "GUACAMOLE", "TOSTADA", "BURRITO", "ENCHILADA",
        "ELOTE", "CACAHUATE", "DURAZNO", "CEREZA", "KIWI", "PERA", "HIGO",
    ],
    "Casa": [
        "COCINA", "SALA", "RECAMARA", "BANO", "GARAJE", "JARDIN", "VENTANA",
        "PUERTA", "TECHO", "PISO", "PARED", "SILLA", "MESA", "SOFA", "CAMA",
        "ALMOHADA", "COBIJA", "ESPEJO", "LAMPARA", "RELOJ", "TELEFONO",
        "COMPUTADORA", "TELEVISION", "RADIO", "LIBRO", "CUADERNO", "LAPIZ",
        "PLUMA", "TIJERAS", "MARTILLO", "DESTORNILLADOR", "LLAVE", "CANDADO",
        "ESCALERA", "BALCON", "REFRIGERADOR", "HORNO", "MICROONDAS", "LICUADORA",
        "TOSTADORA", "PLATO", "VASO", "TAZA", "CUCHARA", "TENEDOR", "CUCHILLO",
        "SARTEN", "OLLA", "ESCOBA", "RECOGEDOR", "LAVADORA", "SECADORA",
        "PLANCHA", "CLOSET", "CAJON", "ESTANTE", "ALFOMBRA", "CORTINA", "COJIN",
        "ESCRITORIO", "ESTUFA", "FREGADERO", "DUCHA", "TINACO", "FOCO",
    ],
    "Ciudad": [
        "ESCUELA", "HOSPITAL", "MERCADO", "PARQUE", "MUSEO", "CINE", "TEATRO",
        "BIBLIOTECA", "IGLESIA", "ESTADIO", "AEROPUERTO", "ESTACION", "PUENTE",
        "CALLE", "AVENIDA", "PLAZA", "FUENTE", "MONUMENTO", "HOTEL",
        "RESTAURANTE", "CAFETERIA", "FARMACIA", "BANCO", "OFICINA", "FABRICA",
        "ALMACEN", "TIENDA", "SUPERMERCADO", "PANADERIA", "PELUQUERIA",
        "GIMNASIO", "PISCINA", "PLAYA", "PUERTO", "FAROLA", "SEMAFORO",
        "AUTOBUS", "TAXI", "METRO", "BICICLETA", "MOTOCICLETA", "CAMION",
        "TREN", "AVION", "BARCO", "HELICOPTERO", "UNIVERSIDAD", "AYUNTAMIENTO",
        "COMISARIA", "CUARTEL", "ESTACIONAMIENTO", "ANDEN", "TUNEL",
    ],
    "Naturaleza": [
        "MONTANA", "VOLCAN", "RIO", "LAGO", "OCEANO", "BOSQUE", "SELVA",
        "DESIERTO", "ISLA", "CUEVA", "VALLE", "COLINA", "CASCADA", "NUBE",
        "LLUVIA", "NIEVE", "VIENTO", "TRUENO", "RAYO", "ARCOIRIS", "LUNA",
        "ESTRELLA", "PLANETA", "COMETA", "ARBOL", "FLOR", "HOJA", "RAIZ",
        "SEMILLA", "HIERBA", "MUSGO", "PIEDRA", "ARENA", "TIERRA", "BARRO",
        "FUEGO", "HUMO", "NIEBLA", "ROCIO", "ORILLA", "ACANTILADO", "GLACIAR",
        "PRADERA", "PANTANO", "ARROYO", "MANANTIAL", "HURACAN", "TORNADO",
        "AVALANCHA", "TERREMOTO", "MAREA", "CORAL", "ALGA", "HELECHO",
    ],
    "Profesion": [
        "MEDICO", "ENFERMERO", "MAESTRO", "INGENIERO", "ARQUITECTO", "ABOGADO",
        "JUEZ", "POLICIA", "BOMBERO", "COCINERO", "PANADERO", "PILOTO",
        "CONDUCTOR", "MECANICO", "ELECTRICISTA", "PLOMERO", "CARPINTERO",
        "ALBANIL", "PINTOR", "MUSICO", "CANTANTE", "ACTOR", "BAILARIN",
        "ESCRITOR", "PERIODISTA", "FOTOGRAFO", "DISENADOR", "PROGRAMADOR",
        "CIENTIFICO", "ASTRONAUTA", "GRANJERO", "VETERINARIO", "DENTISTA",
        "FARMACISTA", "CONTADOR", "EMPRESARIO", "VENDEDOR", "MESERO",
        "BARBERO", "SASTRE", "SOLDADO", "MARINERO", "PESCADOR", "MINERO",
        "CHEF", "CAMARERO", "TRADUCTOR", "PSICOLOGO", "BIOLOGO", "QUIMICO",
    ],
    "Deporte": [
        "FUTBOL", "BASQUETBOL", "BEISBOL", "TENIS", "VOLEIBOL", "NATACION",
        "ATLETISMO", "BOXEO", "JUDO", "KARATE", "CICLISMO", "GOLF", "HOCKEY",
        "RUGBY", "ESQUI", "PATINAJE", "SURF", "BUCEO", "ESCALADA", "GIMNASIA",
        "BALONMANO", "BADMINTON", "PINGPONG", "BOLICHE", "BILLAR", "AJEDREZ",
        "DOMINO", "CARRERA", "MARATON", "TRIATLON", "REMO", "CANOTAJE",
        "ESGRIMA", "LUCHA", "HALTEROFILIA", "PARACAIDISMO", "SKATE", "YOGA",
        "AEROBICS", "HANDBALL", "SOFTBALL", "CRICKET", "POLO", "CURLING",
    ],
    "Objeto": [
        "MOCHILA", "CARTERA", "SOMBRERO", "ZAPATO", "CAMISA", "PANTALON",
        "FALDA", "VESTIDO", "CHAQUETA", "ABRIGO", "BUFANDA", "GUANTE",
        "CINTURON", "ANILLO", "COLLAR", "ARETE", "GAFAS", "PARAGUAS",
        "MALETA", "BOLSA", "CAJA", "BOTELLA", "LINTERNA", "BATERIA", "CABLE",
        "ENCHUFE", "INTERRUPTOR", "TUERCA", "TORNILLO", "CLAVO", "CUERDA",
        "HILO", "TELA", "PAPEL", "CARTON", "PLASTICO", "VIDRIO", "METAL",
        "MADERA", "GOMA", "IMAN", "BRUJULA", "MAPA", "GLOBO", "BANDERA",
        "TROFEO", "MEDALLA", "JUGUETE", "PELOTA", "MUNECA", "ROMPECABEZAS",
        "DADO", "CARTA", "MONEDA", "BILLETE", "CHEQUE", "SELLO", "SOBRE",
        "AGENDA", "CALENDARIO", "PEGATINA", "MARCADOR", "GOMA", "REGLA",
    ],
    "Concepto": [
        "AMOR", "AMISTAD", "FAMILIA", "FELICIDAD", "TRISTEZA", "ENOJO", "MIEDO",
        "VALOR", "HONOR", "VERDAD", "MENTIRA", "SUENO", "ESPERANZA", "LIBERTAD",
        "JUSTICIA", "PAZ", "GUERRA", "TIEMPO", "ESPACIO", "ENERGIA", "FUERZA",
        "VELOCIDAD", "SILENCIO", "RUIDO", "MUSICA", "ARTE", "CIENCIA",
        "HISTORIA", "FUTURO", "PASADO", "PRESENTE", "MEMORIA", "OLVIDO",
        "IDEA", "PENSAMIENTO", "PALABRA", "LENGUAJE", "NUMERO", "COLOR",
        "FORMA", "TAMANO", "PESO", "ALTURA", "PROFUNDIDAD", "DISTANCIA",
        "CAMINO", "VIAJE", "AVENTURA", "PELIGRO", "SEGURIDAD", "SALUD",
        "ENFERMEDAD", "VIDA", "MUERTE", "NACIMIENTO", "INFANCIA", "JUVENTUD",
        "VEJEZ", "TRABAJO", "DESCANSO", "JUEGO", "ESTUDIO", "EXITO", "FRACASO",
        "PREMIO", "CASTIGO", "REGLA", "DERECHO", "DEBER", "SORPRESA",
        "MISTERIO", "SECRETO", "LEYENDA", "MITO", "SUERTE", "DESTINO",
    ],
    "Tecnologia": [
        "INTERNET", "CORREO", "MENSAJE", "LLAMADA", "VIDEO", "FOTO", "CAMARA",
        "PANTALLA", "TECLADO", "RATON", "AUDIFONOS", "ALTAVOZ", "MICROFONO",
        "CARGADOR", "ROUTER", "SERVIDOR", "APLICACION", "PROGRAMA", "CODIGO",
        "ARCHIVO", "CARPETA", "NUBE", "ROBOT", "DRON", "SATELITE", "ANTENA",
        "SENAL", "WIFI", "BLUETOOTH", "DISCO", "MEMORIA", "PROCESADOR",
        "TARJETA", "CHIP", "SENSOR", "IMPRESORA", "ESCANER", "PROYECTOR",
        "TABLETA", "CELULAR", "LAPTOP", "CONSOLA", "JOYSTICK", "PIXEL",
        "ALGORITMO", "DATOS", "FIREWALL", "NAVEGADOR", "PAGINA", "ENLACE",
        "DESCARGA", "ACTUALIZACION", "CONTRASENA", "USUARIO", "PERFIL",
        "NOTIFICACION", "TRANSMISION", "STREAMING", "PODCAST", "HASHTAG",
    ],
    "Transporte": [
        "AUTOMOVIL", "CAMIONETA", "TRACTOR", "AMBULANCIA", "PATRULLA",
        "BOMBEROS", "TRANVIA", "FUNICULAR", "GONDOLA", "FERRY", "YATE",
        "VELERO", "SUBMARINO", "COHETE", "CARRETA", "CARRUAJE", "PATINETA",
        "MONOPATIN", "SCOOTER", "SEGWAY", "LIMUSINA", "FURGONETA", "TRAILER",
        "REMOLQUE", "TANQUE", "JEEP", "CUATRIMOTO", "LANCHA", "KAYAK", "CANOA",
    ],
    "Escuela": [
        "MAESTRA", "ALUMNO", "TAREA", "EXAMEN", "CALIFICACION", "RECREO",
        "PINTARRON", "GIS", "MOCHILA", "UNIFORME", "LABORATORIO", "BIBLIOTECA",
        "DIRECTOR", "SECRETARIA", "MATEMATICAS", "HISTORIA", "GEOGRAFIA",
        "BIOLOGIA", "FISICA", "QUIMICA", "LITERATURA", "INGLES", "EDUCACION",
        "DEPORTES", "MUSICA", "DIBUJO", "TEATRO", "CEREMONIA", "DIPLOMA",
        "TITULO", "BECA", "MATRICULA", "SEMESTRE", "HORARIO", "ASIENTO",
    ],
}

root = Path(__file__).resolve().parents[1]
out_path = root / "src" / "games" / "ahorcadoWords.ts"

seen = set()
entries = []
for hint, words in CATS.items():
    for raw in words:
        w = "".join(ch for ch in raw.upper() if ch.isalpha())
        if len(w) < 4 or len(w) > 14:
            continue
        if w in seen:
            continue
        seen.add(w)
        entries.append((w, hint))

lines = [
    "/** Banco de palabras del Ahorcado (español, sin acentos para el teclado). */",
    "export type AhWordEntry = { word: string; hint: string }",
    "",
    "export const AH_WORD_BANK: AhWordEntry[] = [",
]
for w, h in entries:
    lines.append(f"  {{ word: '{w}', hint: '{h}' }},")
lines.append("]")
lines.append("")
lines.append(f"export const AH_WORD_COUNT = {len(entries)}")
lines.append("")

out_path.write_text("\n".join(lines), encoding="utf-8")
print(f"Wrote {len(entries)} words -> {out_path}")
