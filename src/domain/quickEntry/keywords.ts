/**
 * Vocabulario del registro rápido: palabras habituales en Colombia asociadas
 * a los elementos iniciales (por id). Si el usuario elimina o archiva un
 * elemento, sus palabras simplemente dejan de aplicar. Los elementos creados
 * por el usuario se reconocen por su nombre.
 *
 * Los alias tienen prioridad sobre los nombres: "comida" es Alimentación
 * aunque exista la subcategoría Mascotas › Comida.
 */
export const SUBCATEGORY_KEYWORDS: Record<string, string[]> = {
  'cat-alimentacion--mercado': ['mercado', 'supermercado', 'mercar', 'd1', 'ara', 'exito', 'olimpica', 'jumbo', 'carulla', 'fruver', 'verduras'],
  'cat-alimentacion--restaurantes': ['restaurante', 'cena', 'pizza', 'hamburguesa', 'sushi', 'asadero', 'comidas rapidas'],
  'cat-alimentacion--almuerzo': ['almuerzo', 'corrientazo', 'ejecutivo'],
  'cat-alimentacion--domicilios': ['domicilio', 'rappi', 'ifood', 'didi food'],
  'cat-alimentacion--cafe-y-snacks': ['cafe', 'tinto', 'snack', 'onces', 'mecato', 'gaseosa', 'helado', 'jugo'],
  'cat-alimentacion--panaderia': ['pan', 'panaderia', 'empanada', 'bunuelo', 'arepa'],
  'cat-transporte--transporte-publico': ['bus', 'buseta', 'transmilenio', 'sitp', 'metro', 'mio', 'pasaje', 'tullave', 'colectivo'],
  'cat-transporte--taxi-y-apps': ['taxi', 'uber', 'didi', 'cabify', 'indriver', 'indrive', 'picap'],
  'cat-transporte--gasolina': ['gasolina', 'tanqueo', 'tanqueada', 'combustible', 'acpm', 'diesel', 'gas vehicular'],
  'cat-transporte--parqueadero': ['parqueadero', 'parqueo', 'parking'],
  'cat-transporte--peajes': ['peaje'],
  'cat-transporte--mantenimiento-vehiculo': ['taller', 'mecanico', 'aceite', 'llanta', 'lavada carro', 'soat', 'tecnomecanica'],
  'cat-hogar--arriendo': ['arriendo', 'alquiler', 'renta', 'administracion'],
  'cat-hogar--servicios-publicos': ['luz', 'agua', 'gas', 'energia', 'acueducto', 'epm', 'enel', 'codensa', 'vanti', 'recibo'],
  'cat-hogar--internet-y-tv': ['internet', 'wifi', 'television', 'cable'],
  'cat-hogar--aseo': ['aseo', 'detergente', 'jabon', 'limpieza', 'papel higienico'],
  'cat-hogar--reparaciones': ['plomero', 'electricista', 'cerrajero'],
  'cat-compras--regalos': ['regalo', 'detalle', 'cumpleanos'],
  'cat-compras--papeleria': ['papeleria', 'cuaderno', 'esfero', 'fotocopias', 'impresion'],
  'cat-compras--ferreteria': ['ferreteria', 'tornillo', 'pintura'],
  'cat-entretenimiento--cine': ['cine', 'pelicula', 'cinecolombia', 'procinal', 'crispetas'],
  'cat-entretenimiento--salidas': ['rumba', 'bar', 'cerveza', 'pola', 'trago', 'discoteca', 'salida'],
  'cat-entretenimiento--eventos-y-conciertos': ['concierto', 'evento', 'boleta', 'teatro', 'festival'],
  'cat-entretenimiento--juegos': ['videojuego', 'steam', 'playstation', 'xbox', 'nintendo'],
  'cat-entretenimiento--viajes': ['viaje', 'hotel', 'vuelo', 'tiquete', 'airbnb', 'hostal'],
  'cat-entretenimiento--deportes': ['futbol', 'cancha', 'piscina'],
  'cat-salud--medicamentos': ['farmacia', 'drogueria', 'medicina', 'medicamento', 'pastillas', 'remedio'],
  'cat-salud--consultas-medicas': ['medico', 'consulta', 'cita medica', 'doctor', 'especialista'],
  'cat-salud--odontologia': ['odontologo', 'dentista', 'ortodoncia'],
  'cat-salud--eps-y-prepagada': ['eps', 'prepagada', 'copago'],
  'cat-salud--examenes': ['examen', 'laboratorio', 'radiografia'],
  'cat-salud--gimnasio': ['gimnasio', 'gym', 'smartfit', 'bodytech'],
  'cat-educacion--matricula': ['matricula', 'semestre', 'universidad', 'colegio', 'pension'],
  'cat-educacion--cursos': ['curso', 'clase', 'udemy', 'platzi', 'coursera', 'ingles'],
  'cat-educacion--libros': ['libro'],
  'cat-educacion--materiales': ['materiales', 'utiles'],
  'cat-ropa--prendas': ['ropa', 'camisa', 'camiseta', 'pantalon', 'jean', 'vestido', 'chaqueta', 'buzo', 'blusa'],
  'cat-ropa--calzado': ['zapatos', 'tenis', 'zapatillas', 'botas', 'sandalias', 'chanclas'],
  'cat-ropa--lavanderia': ['lavanderia', 'tintoreria'],
  'cat-tecnologia--celular': ['celular', 'telefono', 'iphone', 'smartphone'],
  'cat-tecnologia--computador': ['computador', 'portatil', 'laptop', 'pc', 'tablet'],
  'cat-tecnologia--accesorios-tecnologicos': ['audifonos', 'cargador', 'mouse', 'teclado', 'cable usb'],
  'cat-suscripciones--streaming': ['netflix', 'disney', 'hbo', 'max', 'prime video', 'youtube premium', 'crunchyroll', 'paramount'],
  'cat-suscripciones--musica': ['spotify', 'deezer', 'apple music'],
  'cat-suscripciones--apps-y-software': ['icloud', 'google one', 'chatgpt', 'office', 'microsoft 365', 'adobe'],
  'cat-suscripciones--plan-de-celular': ['plan celular', 'recarga', 'minutos', 'datos'],
  'cat-suscripciones--membresias': ['membresia'],
  'cat-deudas--prestamos': ['prestamo', 'cuota'],
  'cat-deudas--intereses': ['interes', 'intereses'],
  'cat-mascotas--comida': ['concentrado', 'purina', 'dog chow', 'whiskas'],
  'cat-mascotas--veterinario': ['veterinario', 'veterinaria', 'vacuna'],
  'cat-mascotas--aseo-y-peluqueria': ['peluqueria canina', 'arena gato'],
  'cat-otros--impuestos': ['impuesto', 'predial', 'dian', 'multa', 'comparendo'],
  'cat-otros--donaciones': ['donacion', 'limosna', 'diezmo'],
};

export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'cat-alimentacion': ['comida', 'desayuno', 'comer', 'alimentos'],
  'cat-transporte': ['transporte', 'movilidad'],
  'cat-hogar': ['casa', 'hogar'],
  'cat-entretenimiento': ['diversion', 'ocio', 'paseo'],
  'cat-salud': ['salud'],
  'cat-educacion': ['estudio'],
  'cat-mascotas': ['mascota', 'perro', 'gato'],
  'cat-deudas': ['deuda', 'credito hipotecario'],
};

export const ACCOUNT_KEYWORDS: Record<string, string[]> = {
  'acc-efectivo': ['cash', 'efectivo'],
  'acc-daviplata': ['davi'],
  'acc-bancolombia': ['bancol', 'bc'],
  'acc-nu': ['nubank'],
  'acc-tarjeta-debito': ['td', 'debito'],
};

/** Sirven para cualquier cuenta de tipo tarjeta de crédito; con varias tarjetas, se pregunta cuál. */
export const CREDIT_CARD_KEYWORDS = ['tarjeta credito', 'tc', 'credito'];

export const PAYMENT_METHOD_KEYWORDS: Record<string, string[]> = {
  'pm-efectivo': ['cash'],
  'pm-tarjeta-credito': ['tc', 'credito'],
  'pm-tarjeta-debito': ['td', 'debito'],
  'pm-transferencia': ['transf', 'transfer'],
  'pm-pago-movil': ['qr'],
};

/** Palabras sin significado propio que se ignoran al comparar. */
export const STOPWORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'un', 'una', 'al', 'a']);

/** Preposiciones que suelen preceder a una cuenta o método ("con nequi", "en efectivo"). */
export const CONNECTORS = new Set(['en', 'con', 'por', 'via', 'desde', 'de', 'pague', 'pagado']);

/** Expresiones de fecha relativa → días de diferencia con hoy. */
export const RELATIVE_DATES: Record<string, number> = {
  hoy: 0,
  ayer: -1,
  anteayer: -2,
  antier: -2,
};
