import { Skeleton } from './Skeleton';

type ImageCardProps = {
  url: string | null;
  loading: boolean;
  onRemix: () => void;
};

export const ImageCard = ({ url, loading, onRemix }: ImageCardProps) => (
  <article className="image-card">
    {loading || !url ? (
      <Skeleton />
    ) : (
      <>
        <img className="generated-image fade-in" src={url} alt="Generated result" />
        <button className="remix-btn" onClick={onRemix}>
          Remix
        </button>
      </>
    )}
  </article>
);
