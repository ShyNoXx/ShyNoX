/** HTTP controllers for catalog + follow endpoints. */
import { Request, Response } from 'express';
import { z } from 'zod';
import { AnimeService } from '../services/AnimeService';
import { NotFoundError, ValidationError } from '../utils/errors';

const followSchema = z.object({
  animeId: z.number().int().positive(),
  title: z.string().min(1).max(500).optional(),
  posterUrl: z.string().url().optional(),
});

const unfollowSchema = z.object({
  animeId: z.number().int().positive(),
});

export class AnimeController {
  constructor(private readonly service = new AnimeService()) {}

  search = async (req: Request, res: Response): Promise<void> => {
    const q = (req.query.q as string | undefined)?.trim();
    if (!q) throw new ValidationError('Query parameter "q" is required');
    res.json({ data: await this.service.search(q) });
  };

  trending = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.service.trending() });
  };

  popular = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.service.popular() });
  };

  airing = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.service.airing() });
  };

  detail = async (req: Request, res: Response): Promise<void> => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Invalid anime id');
    const detail = await this.service.detail(id);
    if (!detail) throw new NotFoundError('Anime not found');
    res.json({ data: detail });
  };

  follow = async (req: Request, res: Response): Promise<void> => {
    const body = followSchema.parse(req.body);
    const row = await this.service.follow(body.animeId, body.title, body.posterUrl);
    res.status(201).json({ data: row });
  };

  unfollow = async (req: Request, res: Response): Promise<void> => {
    const body = unfollowSchema.parse(req.body);
    await this.service.unfollow(body.animeId);
    res.json({ data: { animeId: body.animeId, followed: false } });
  };

  following = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.service.list() });
  };
}
