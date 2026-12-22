import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  browseListings,
  createListing,
  deleteListing,
  getListingById,
  listMyListings,
  updateListing,
} from "./listing.service";
import {
  ListingCreateBody,
  ListingQuery,
  ListingUpdateBody,
  MyListingsQuery,
} from "./listing.validator";

const actorFrom = (req: Request) => ({
  id: req.user!._id.toString(),
  role: req.user!.role,
});

export const browse = async (req: Request, res: Response) => {
  const result = await browseListings(req.query as unknown as ListingQuery);
  return sendSuccess(res, result, "Listings retrieved");
};

export const getMine = async (req: Request, res: Response) => {
  const result = await listMyListings(
    actorFrom(req).id,
    req.query as unknown as MyListingsQuery
  );
  return sendSuccess(res, result, "Your listings retrieved");
};

export const getById = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const listing = await getListingById(id, actorFrom(req));
  return sendSuccess(res, listing, "Listing retrieved");
};

export const create = async (req: Request, res: Response) => {
  const listing = await createListing(
    actorFrom(req).id,
    req.body as ListingCreateBody
  );
  return sendSuccess(res, listing, "Listing submitted for approval", 201);
};

export const update = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const listing = await updateListing(id, actorFrom(req), req.body as ListingUpdateBody);
  return sendSuccess(res, listing, "Listing updated");
};

export const remove = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const listing = await deleteListing(id, actorFrom(req));
  return sendSuccess(res, listing, "Listing deleted");
};
