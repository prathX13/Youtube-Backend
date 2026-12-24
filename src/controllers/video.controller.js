import mongoose, { isValidObjectId } from "mongoose";
import { Video } from "../models/video.model.js";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandlers.js";
import { uploadOnCloudinary, deleteOnCloudinary } from "../utils/cloudnary.js";
import { json } from "express";

const getAllVideos = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    query,
    sortBy = "createdAt",
    sortType = "desc",
    userId,
  } = req.query;
  //TODO: get all videos based on query, sort, pagination

  const pageNumber = Number(page);
  const limitNumber = Number(limit);

  if (
    !Number.isSafeInteger(pageNumber) ||
    !Number.isSafeInteger(limitNumber) ||
    pageNumber < 1 ||
    limitNumber < 1 ||
    limitNumber > 100
  ) {
    throw new ApiError(400, "Invalid pagination parameters");
  }

  const matchStage = {
    isPublished: true,
  };

  if (query !== undefined && typeof query !== "string") {
    throw new ApiError(400, "Invalid search query");
  }

  if (query?.trim()) {
    matchStage.$text = {
      $search: query.trim(),
    };
  }

  if (userId) {
    if (!isValidObjectId(userId)) {
      throw new ApiError(400, "Invalid user ID");
    }

    matchStage.owner = new mongoose.Types.ObjectId(userId);
  }

  const allowedSortField = ["views", "createdAt", "duration", "title"];

  if (
    !allowedSortField.includes(sortBy) ||
    !["asc", "desc"].includes(sortType)
  ) {
    throw new ApiError(400, "Invalid sorting parameter");
  }

  const video = Video.aggregate([
    {
      $match: matchStage,
    },

    {
      $sort: {
        [sortBy]: sortType === "asc" ? 1 : -1,
        _id: -1,
      },
    },

    {
      $lookup: {
        from: "users",
        localField: "owner",
        foreignField: "_id",
        as: "owner",

        pipeline: [
          {
            $project: {
              username: 1,
              fullName: 1,
              avatar: 1,
            },
          },
        ],
      },
    },

    {
      $addFields: {
        owner: {
          $first: "$owner",
        },
      },
    },
  ]);

  const options = {
    page: pageNumber,
    limit: limitNumber,
  };

  const videos = await Video.aggregatePaginate(video, options);

  return res
    .status(200)
    .json(new ApiResponse(200, videos, "Video fetched successfully"));
});

const publishAVideo = asyncHandler(async (req, res) => {
  const { title, description } = req.body;
  // TODO: get video, upload to cloudinary, create video

  if ([title, description].some((field) => field?.trim() === "")) {
    throw new ApiError(400, "All fields are required");
  }

  const videoLocalPath = req.files?.videoFile?.[0]?.path;
  const thumbnailLocalPath = req.files?.thumbnail?.[0]?.path;

  if (!videoLocalPath || !thumbnailLocalPath) {
    throw new ApiError(400, "Video File and thumbnail is required");
  }

  const videoFile = await uploadOnCloudinary(videoLocalPath);
  const thumbnail = await uploadOnCloudinary(thumbnailLocalPath);

  if (!videoFile || !thumbnail) {
    throw new ApiError(400, "Video File and thumbnail is required");
  }

  const video = await Video.create({
    videoFile: videoFile.url,
    videoPublicId: videoFile.public_id,
    thumbnail: thumbnail.url,
    thumbnailPublicId: thumbnail.public_id,
    title: title.trim(),
    description: description.trim(),
    duration: videoFile.duration,
    owner: req.user._id,
  });

  const videoUploaded = await Video.findById(video._id);

  if (!videoUploaded) {
    throw new ApiError(500, "Vide0 uploading failed");
  }
  return res
    .status(200)
    .json(new ApiResponse(201, video, "Video pblished succssfully"));
});

const getVideoById = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  //TODO: get video by id

  // Step 1: Validate the videoId

  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid video ID");
  }
  // Step 2: Find the published video using videoId

  const video = await Video.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(videoId),
        isPublished: true,
      },
    },

    {
      $lookup: {
        from: "users",
        localField: "owner",
        foreignField: "_id",
        as: "owner",

        pipeline: [
          {
            $project: {
              username: 1,
              fullName: 1,
              avatar: 1,
            },
          },
        ],
      },
    },
  ]);

  if (!video.length) {
    throw new ApiError(404, "Video not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, video[0], "Video fetched successfully"));
  // Step 3: Fetch the video owner's details

  // Step 4: Get the total number of likes

  // Step 5: Check whether the logged-in user has liked the video

  // Step 6: Check whether the video exists

  // Step 7: Increment the views of the video

  // Step 8: Add the video to the user's watch history

  // Step 9: Return the response
});

const updateVideo = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  //TODO: update video details like title, description, thumbnail

  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const { title, description } = req.body;

  const thumbnailLocalPath = req.file?.path;

  if (!title && !description && !req.file) {
    throw new ApiError(400, "At least one field is required");
  }

  const updateFields = {};

  if (title !== undefined) {
    if (typeof title !== "string" || !title.trim()) {
      throw new ApiError(400, "Invalid title");
    }
    updateFields.title = title.trim();
  }

  if (description !== undefined) {
    if (typeof description !== "string" || !description.trim()) {
      throw new ApiError(400, "Invalid description");
    }
    updateFields.description = description.trim();
  }

  if (thumbnailLocalPath) {
    const thumbnail = await uploadOnCloudinary(thumbnailLocalPath);

    if (!thumbnail || thumbnail.resource_type !== "image") {
      throw new ApiError(400, "Thumbnail upload failed or invalid image");
    }
    updateFields.thumbnail = thumbnail.secure_url;
    updateFields.thumbnailPublicId = thumbnail.public_id;
  }

  const video = await Video.findOneAndUpdate(
    {
      _id: videoId,
      owner: req.user._id,
    },
    {
      $set: updateFields,
    },
    { new: true }
  );

  if (!video) {
    throw new ApiError(404, "Video not found or access denied");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, video, "Video updated successfully"));
});

const deleteVideo = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  //TODO: delete video

  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid videoId");
  }

  const video = await Video.findById(videoId);

  if (!video) {
    throw new ApiError(404, "Video not found");
  }

  if (video?.owner.toString() !== req.user?._id.toString()) {
    throw new ApiError(403, "Unauthorized user");
  }

  await deleteOnCloudinary(video.videoPublicId, "video");
  await deleteOnCloudinary(video.thumbnailPublicId, "image");

  const videoDelete = await Video.findByIdAndDelete(video?._id);

  if (!videoDelete) {
    throw new ApiError(400, "Video deletion failed");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Video deleted sucessfully"));
});

const togglePublishStatus = asyncHandler(async (req, res) => {
  const { videoId } = req.params;

  if (!isValidObjectId(videoId)) {
    throw new ApiError(400, "Invalid video Id");
  }

  const video = await Video.findById(videoId);

  if (!video) {
    throw new ApiError(404, "Video not found");
  }

  if (!video?.owner.equals(req.user._id)) {
    throw new ApiError(403, "Invalid user");
  }

  video.isPublished = !video.isPublished;

  await video.save();

  return res
    .status(200)
    .json(new ApiResponse(200, video, "video publish toggle successfully"));
});

export {
  getAllVideos,
  publishAVideo,
  getVideoById,
  updateVideo,
  deleteVideo,
  togglePublishStatus,
};
