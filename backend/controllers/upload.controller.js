import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { pool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ruta base donde estarán todas las imágenes subidas
const BASE_UPLOAD_DIR = path.join(__dirname, '../../frontend/public/img/');

// ==========================================
// FUNCIÓN AUXILIAR PARA ACTUALIZAR LA DB
// ==========================================
// Cada vez que añadas una nueva tabla que use imágenes (ej: shop_items), 
// solo tendrás que añadir una línea aquí.
const updateImageReferencesInDB = async (oldFilename, newFilename) => {
    if (oldFilename === newFilename) return; // Si el nombre no cambió, no hace nada

    try {
        // Actualizar en la tabla del Gachapón
        await pool.query(
            'UPDATE gacha_items SET imagen = ? WHERE imagen = ?',
            [newFilename, oldFilename]
        );

        // 🔥 FUTURO: Cuando crees la tienda, descomenta esta línea:
        // await pool.query('UPDATE shop_items SET imagen = ? WHERE imagen = ?', [newFilename, oldFilename]);

    } catch (error) {
        console.error("Error actualizando referencias en la BD:", error);
    }
};

// 1. SUBIR IMAGEN (No toca la BD)
export const uploadImage = async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No se ha subido ninguna imagen.' });

    let category = req.body.category || 'pokemon';
    category = category.replace(/[^a-z0-9]/gi, '').toLowerCase(); 
    
    let customName = req.body.customName ? req.body.customName.trim() : null;
    let filename;

    if (customName) {
        customName = customName.replace(/[^a-zA-Z0-9-_]/g, '');
        filename = `${customName}.webp`;
    } else {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        filename = `img-${uniqueSuffix}.webp`;
    }

    try {
        const uploadPath = path.join(BASE_UPLOAD_DIR, category, filename);
        const dir = path.dirname(uploadPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        await sharp(req.file.buffer)
            .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80 })
            .toFile(uploadPath);

        res.json({ message: 'Imagen subida', filename, category });
    } catch (error) {
        console.error("Error procesando imagen:", error);
        res.status(500).json({ message: 'Error al procesar la imagen.' });
    }
};

// 2. LISTAR IMÁGENES POR CATEGORÍA
export const getImages = async (req, res) => {
    let category = req.params.category || 'pokemon';
    category = category.replace(/[^a-z0-9]/gi, '').toLowerCase();

    const dirPath = path.join(BASE_UPLOAD_DIR, category);

    try {
        if (!fs.existsSync(dirPath)) {
            return res.json([]);
        }

        const files = await fs.promises.readdir(dirPath);
        const imageFiles = files.filter(file => /\.(webp|png|jpg|jpeg|gif)$/i.test(file));
        
        res.json(imageFiles);
    } catch (error) {
        console.error("Error leyendo directorio:", error);
        res.status(500).json({ message: 'Error al listar imágenes.' });
    }
};

// 3. ELIMINAR IMAGEN (No toca la BD)
export const deleteImage = async (req, res) => {
    let category = req.params.category || 'pokemon';
    category = category.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const { filename } = req.params;

    const filePath = path.join(BASE_UPLOAD_DIR, category, filename);

    try {
        if (fs.existsSync(filePath)) {
            await fs.promises.unlink(filePath);
            res.json({ message: 'Imagen eliminada correctamente' });
        } else {
            res.status(404).json({ message: 'Imagen no encontrada' });
        }
    } catch (error) {
        console.error("Error eliminando imagen:", error);
        res.status(500).json({ message: 'Error al eliminar la imagen' });
    }
};

// 4. REEMPLAZAR IMAGEN (Sí toca la BD si cambia el nombre)
export const replaceImage = async (req, res) => {
    let category = req.body.category || 'pokemon';
    category = category.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const { filename } = req.params; // Nombre actual
    const customName = req.body.customName ? req.body.customName.trim() : null;

    const oldFilePath = path.join(BASE_UPLOAD_DIR, category, filename);
    
    // Si nos mandan un nombre nuevo, lo usamos. Si no, conservamos el viejo.
    let baseName = customName 
        ? customName.replace(/[^a-zA-Z0-9-_]/g, '') 
        : filename.split('.').slice(0, -1).join('.');
    
    const newFilename = `${baseName}.webp`;
    const newFilePath = path.join(BASE_UPLOAD_DIR, category, newFilename);

    try {
        // CASO A: Se ha subido una nueva imagen
        if (req.file) {
            await sharp(req.file.buffer)
                .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 80 })
                .toFile(newFilePath);

            // Borramos la imagen antigua si el nombre ha cambiado
            if (filename !== newFilename && fs.existsSync(oldFilePath)) {
                await fs.promises.unlink(oldFilePath);
            }
        } 
        // CASO B: Solo se quiere renombrar la imagen existente
        else {
            if (filename !== newFilename) {
                if (!fs.existsSync(oldFilePath)) {
                    return res.status(404).json({ message: 'La imagen original no existe.' });
                }
                await fs.promises.rename(oldFilePath, newFilePath);
            }
        }

        // Actualizamos las referencias en la base de datos si el nombre cambió
        await updateImageReferencesInDB(filename, newFilename);

        res.json({ 
            message: 'Imagen actualizada correctamente',
            filename: newFilename 
        });
    } catch (error) {
        console.error("Error al editar imagen:", error);
        res.status(500).json({ message: 'Error al actualizar la imagen.' });
    }
};

// 5. CONVERTIR IMAGEN EXISTENTE A WEBP (Sí toca la BD si cambia el nombre)
export const convertImage = async (req, res) => {
    let category = req.params.category || 'pokemon';
    category = category.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const { filename } = req.params;

    const oldFilePath = path.join(BASE_UPLOAD_DIR, category, filename);

    try {
        if (!fs.existsSync(oldFilePath)) {
            return res.status(404).json({ message: 'Imagen no encontrada' });
        }

        if (filename.endsWith('.webp')) {
            return res.json({ message: 'La imagen ya es WebP', filename });
        }

        const newFilename = filename.split('.').slice(0, -1).join('.') + '.webp';
        const newFilePath = path.join(BASE_UPLOAD_DIR, category, newFilename);

        await sharp(oldFilePath)
            .webp({ quality: 80 })
            .toFile(newFilePath);

        await fs.promises.unlink(oldFilePath);

        // 🔥 ACTUALIZAMOS LA BD
        await updateImageReferencesInDB(filename, newFilename);

        res.json({ message: 'Imagen convertida a WebP y base de datos actualizada', filename: newFilename });
    } catch (error) {
        console.error("Error convirtiendo imagen:", error);
        res.status(500).json({ message: 'Error al convertir la imagen' });
    }
};