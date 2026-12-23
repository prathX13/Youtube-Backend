import { v2 as cloudinary } from "cloudinary";
import { log } from "console";
import fs from "fs";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET, // Click 'View API Keys' above to copy your API secret
});

const uploadOnCloudinary = async (localFilePath) => {
  console.log(localFilePath);

  try {
    if (!localFilePath) return null;

    //upload file on cloudinary

    const response = await cloudinary.uploader.upload(localFilePath, {
      resource_type: "auto",
    });

    //file has been uploaded succesfully
    console.log(response.url);
    console.log(response);

    fs.unlinkSync(localFilePath);
    return response;
  } catch (error) {
    console.error("Cloudinary upload failed:", error.message);
    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath); //removes the locally saved temporary file as the upload operation got failed
    }

    return null;
  }
};

const deleteOnCloudinary = async (public_id, resource_type = "image") => {
  try {
    if (!public_id) return null;

    //delete file from cloudinary

    const result = await cloudinary.uploader.destroy(public_id, {
      resource_type: resource_type,
    });

    return result;
  } catch (error) {
    console.log("delete on cloudinary failed", error.message);
    throw error;
  }
};

export { uploadOnCloudinary, deleteOnCloudinary };
