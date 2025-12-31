import dotenv from "dotenv";
import path from "path";
import fs from "fs";

// Load env vars from .env.local BEFORE other imports
// We use process.cwd() to ensure we find the file from the project root
dotenv.config({ path: path.join(process.cwd(), ".env.local") });

async function seed() {
    console.log("🌱 Starting seed process...");

    // Debug logging (masked)
    const uri = process.env.MONGODB_URI;
    console.log("DEBUG: MONGODB_URI status:", uri ? "Defined" : "Undefined");

    if (!uri) {
        console.error("❌ MONGODB_URI is missing from .env.local");
        process.exit(1);
    }

    // Dynamic imports to prevent hoisting issues
    const { default: dbConnect } = await import("@/lib/db");
    const { default: Book } = await import("@/models/Book");
    const { uploadToS3 } = await import("@/lib/s3");

    const SAMPLE_BOOKS = [
        {
            title: "The Great Algorithm",
            author: "Ada Lovelace",
            description: "A journey into the origins of computing.",
            price: 29.99,
            tags: ["history", "science", "computing"],
        },
        {
            title: "Cloud Native Patterns",
            author: "Cornelia Davis",
            description: "Designing change-tolerant software.",
            price: 45.50,
            tags: ["tech", "cloud", "architecture"],
        },
        {
            title: "Mystery of the Blue Train",
            author: "Agatha Christie",
            description: "A classic whodunit on a luxury train.",
            price: 15.99,
            tags: ["mystery", "fiction"],
        }
    ];

    try {
        await dbConnect();
        console.log("✅ Connected to MongoDB");

        // generic cover image from public/logo.png
        const imagePath = path.join(process.cwd(), "public", "logo.png");
        let coverUrl = "";

        if (fs.existsSync(imagePath)) {
            console.log("📤 Uploading placeholder image to S3...");
            const fileBuffer = fs.readFileSync(imagePath);
            // We need to handle the promise properly
            try {
                const uploadResult = await uploadToS3(
                    fileBuffer,
                    "seed-logo.png",
                    "image/png",
                    "covers"
                );
                coverUrl = uploadResult.url;
                console.log("✅ Image uploaded:", coverUrl);
            } catch (s3Error) {
                console.error("⚠️ S3 Upload failed:", s3Error);
                console.warn("Using placeholder URL instead.");
                coverUrl = "https://via.placeholder.com/150";
            }
        } else {
            console.warn("⚠️ logo.png not found, skipping S3 upload. Using placeholder URL.");
            coverUrl = "https://via.placeholder.com/150";
        }

        console.log("📚 Creating/Updating books...");
        for (const bookData of SAMPLE_BOOKS) {
            // Upsert to avoid duplicates
            await Book.findOneAndUpdate(
                { title: bookData.title },
                {
                    ...bookData,
                    coverImage: coverUrl,
                    previewUrls: [coverUrl],
                    images: [coverUrl],
                    fileUrl: "https://example.com/dummy.pdf",
                    s3Key: "dummy-key"
                },
                { upsert: true, new: true }
            );
            console.log(`✨ Processed: ${bookData.title}`);
        }

        console.log("✅ Seeding complete!");
        process.exit(0);

    } catch (error) {
        console.error("❌ Seeding failed:", error);
        process.exit(1);
    }
}

seed();
