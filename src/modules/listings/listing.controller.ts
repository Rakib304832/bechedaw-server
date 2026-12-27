import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  browseListings,
  getListingById,
  createListing,
  listMyListings,
  updateListing,
  deleteListing,
  approveListing,
  rejectListing,
  featureListing,
  listPendingListings,
  listAllAdminListings,
} from "./listing.service";
import {
  ListingCreateBody,
  ListingQuery,
  ListingUpdateBody,
  MyListingsQuery,
  AdminListingQuery,
  AdminAllListingsQuery,
} from "./listing.validator";

const actorFrom = (req: Request) => ({
  id: req.user!._id.toString(),
  role: req.user!.role,
});

// Public endpoints (e.g. listing details) may run without an authenticated user.
const optionalActorFrom = (req: Request) =>
  req.user ? actorFrom(req) : undefined;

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
  const listing = await getListingById(
    req.params.id as string,
    optionalActorFrom(req)
  );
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
  const listing = await updateListing(
    req.params.id as string,
    actorFrom(req),
    req.body as ListingUpdateBody
  );
  return sendSuccess(res, listing, "Listing updated");
};

export const remove = async (req: Request, res: Response) => {
  const listing = await deleteListing(req.params.id as string, actorFrom(req));
  return sendSuccess(res, listing, "Listing deleted");
};

export const approve = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const listing = await approveListing(id);
  return sendSuccess(res, listing, "Listing approved");
};

export const reject = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const listing = await rejectListing(id);
  return sendSuccess(res, listing, "Listing rejected");
};

export const feature = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { isFeatured } = req.body as { isFeatured: boolean };
  const listing = await featureListing(id, isFeatured);
  return sendSuccess(res, listing, "Listing featured");
};

export const listPending = async (req: Request, res: Response) => {
  const result = await listPendingListings(req.query as unknown as AdminListingQuery);
  return sendSuccess(res, result, "Pending listings retrieved");
};

export const adminAll = async (req: Request, res: Response) => {
  const result = await listAllAdminListings(
    req.query as unknown as AdminAllListingsQuery
  );
  return sendSuccess(res, result, "Listings retrieved");
};
