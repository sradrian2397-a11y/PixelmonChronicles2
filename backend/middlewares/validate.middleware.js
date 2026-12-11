// Valida que un parámetro sea un entero positivo
export function validateInt(paramName) {
    return (req, res, next) => {
        const value = req.params[paramName];

        if (!/^\d+$/.test(value || '')) {
            return res.status(400).json({ message: 'Parámetro no válido' });
        }

        next();
    };
}

// Valida que un parámetro sea texto con longitud máxima y sin rutas
export function validateText(paramName, maxLength = 100) {
    return (req, res, next) => {
        const value = req.params[paramName];

        if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
            return res.status(400).json({ message: 'Parámetro no válido' });
        }

        // Bloquear path traversal y caracteres de control
        if (value.includes('..') || value.includes('/') || value.includes('\\') || value.includes('\0')) {
            return res.status(400).json({ message: 'Parámetro no válido' });
        }

        next();
    };
}

// Valida que un parámetro esté en una lista blanca
export function validateEnum(paramName, allowed) {
    return (req, res, next) => {
        const value = req.params[paramName];

        if (!allowed.includes(value)) {
            return res.status(400).json({ message: 'Parámetro no válido' });
        }

        next();
    };
}