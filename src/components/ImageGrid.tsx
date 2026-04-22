import { ImageCard } from './ImageCard';

type ImageState = {
  id: number;
  url: string | null;
  loading: boolean;
};

type ImageGridProps = {
  images: ImageState[];
  onRemix: () => void;
};

export const ImageGrid = ({ images, onRemix }: ImageGridProps) => (
  <section className="image-grid">
    {images.map((image) => (
      <ImageCard key={image.id} url={image.url} loading={image.loading} onRemix={onRemix} />
    ))}
  </section>
);
