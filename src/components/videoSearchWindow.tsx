import React, { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Container, Typography, Box, CardContent, Card, CardMedia, CardActions, Button, Input, Slide, IconButton, ToggleButton, ToggleButtonGroup, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Link } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import LinkIcon from "@mui/icons-material/Link";
import SearchIcon from "@mui/icons-material/Search";
import { getYouTubeApiKey, saveYouTubeApiKey, searchYouTubeVideos } from "./youtube/youtubeSearch";
import type { Manifest, YouTubeSearchItem } from "../types";

type InputMode = "url" | "search";

function getYouTubeVideoId(value: string): string | null {
  let url: URL;
  try {
    const input = value.trim();
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  let videoId: string | null = null;

  if (hostname === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(hostname)) {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v");
    } else {
      videoId = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] ?? null;
    }
  }

  return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
}

export default function VideoSearch({
  mode,
  manifestData,
  setManifestData,
  onOpenVideoModal,
}: {
  mode?: string;
  manifestData?: Manifest;
  setManifestData?: Dispatch<SetStateAction<Manifest>>;
  onOpenVideoModal: (videoId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [inputMode, setInputMode] = useState<InputMode>("url");
  const [items, setItems] = useState<YouTubeSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState("");
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyDialogError, setApiKeyDialogError] = useState("");

  const open = inputMode === "search" && (loading || items.length > 0 || error !== "");

  async function runSearch(searchQuery: string, apiKey: string) {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const results = await searchYouTubeVideos(searchQuery, apiKey);
      setItems(results);
    } catch (err: any) {
      setError(err?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const apiKey = getYouTubeApiKey();
    if (!apiKey) {
      setApiKeyInput("");
      setApiKeyDialogError("");
      setApiKeyDialogOpen(true);
      return;
    }
    void runSearch(query.trim(), apiKey);
  }

  function closeApiKeyDialog() {
    setApiKeyDialogOpen(false);
    setApiKeyInput("");
    setApiKeyDialogError("");
  }

  function submitApiKey() {
    const apiKey = apiKeyInput.trim();
    if (!apiKey) {
      setApiKeyDialogError("Paste your YouTube Data API key to continue.");
      return;
    }

    saveYouTubeApiKey(apiKey);
    closeApiKeyDialog();
    void runSearch(query.trim(), apiKey);
  }

  function addVideoFromUrl(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const videoId = getYouTubeVideoId(query);
    if (!videoId) {
      setError("Enter a valid YouTube video URL.");
      return;
    }
    if (!manifestData || !setManifestData) {
      setError("The video list is unavailable.");
      return;
    }
    if (
      [...manifestData.to_edit, ...manifestData.in_progress, ...manifestData.completed]
        .some((video) => video.videoId === videoId)
    ) {
      setError("This video is already in your lists.");
      return;
    }

    setManifestData((prev) => ({
      ...prev,
      to_edit: [
        ...prev.to_edit,
        {
          videoId,
          title: `YouTube video (${videoId})`,
          channelTitle: "",
          publishedAt: "",
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          clips: [],
        },
      ],
    }));
    setQuery("");
    setSuccess("Video added to the To Edit List.");
  }

  function handleSubmit(e: React.FormEvent) {
    if (inputMode === "url") {
      addVideoFromUrl(e);
    } else {
      void onSearch(e);
    }
  }

  function handleModeChange(_event: React.MouseEvent<HTMLElement>, nextMode: InputMode | null) {
    if (!nextMode) return;
    setInputMode(nextMode);
    setQuery("");
    setItems([]);
    setError("");
    setSuccess("");
  }

  function closeResults() {
    setItems([]);
    setError("");
    setLoading(false);
    setQuery("");
  }

  function addToManifest(video: YouTubeSearchItem) {
    if (!video.id.videoId) return;
    if (!manifestData || !setManifestData) return;
    if (manifestData.to_edit.find((v) => v.videoId === video.id.videoId)) {
      return;
    }

    const newVideoItem = {
      videoId: video.id.videoId,
      title: video.snippet.title,
      channelTitle: video.snippet.channelTitle,
      publishedAt: video.snippet.publishedAt,
      thumbnailUrl: video.snippet.thumbnails?.medium?.url || "",
      clips: [],
    };

    setManifestData({
      ...manifestData,
      to_edit: [...manifestData.to_edit, newVideoItem],
    });
  }

  return (
    <>
      {/* Search input */}
      <Container sx={[mode === "DEBUG" && { border: '3px solid green', borderRadius: 2 }]}>
        <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", gap: 1, margin: 1, alignItems: "center" }}>
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setError("");
              setSuccess("");
            }}
            placeholder={inputMode === "url" ? "Paste a YouTube video URL…" : "Search YouTube videos…"}
            sx={{ color: "text.secondary" }}
            style={{ flex: 1, padding: 10, fontSize: 16 }}
          />
          <Button type="submit" disabled={loading || !query.trim()} variant="contained">
            {inputMode === "url" ? "Add video" : loading ? "Searching…" : "Search"}
          </Button>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={inputMode}
            onChange={handleModeChange}
            aria-label="Video input mode"
          >
            <ToggleButton value="url" aria-label="Add video by URL" title="Add video by URL">
              <LinkIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="search" aria-label="Search YouTube" title="Search YouTube">
              <SearchIcon fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {error && <Typography sx={{ color: "error.main" }}>{error}</Typography>}
        {success && <Typography sx={{ color: "success.main" }}>{success}</Typography>}
      </Container>

      <Dialog open={apiKeyDialogOpen} onClose={closeApiKeyDialog} fullWidth maxWidth="sm">
        <DialogTitle>YouTube search setup</DialogTitle>
        <DialogContent sx={{ userSelect: "text" }}>
          <Typography paragraph>
            A YouTube Data API key is needed to search videos. Follow these steps, then paste your key below:
          </Typography>
          <Box component="ol" sx={{ pl: 3, my: 1, "& li": { mb: 1 } }}>
            <li>
              <Typography>
                Create a project in the{" "}
                <Link href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">
                  Google Cloud Console
                </Link>.
              </Typography>
            </li>
            <li>
              <Typography>
                Enable{" "}
                <Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">
                  YouTube Data API v3
                </Link>.
              </Typography>
            </li>
            <li>
              <Typography>
                Create an API key in{" "}
                <Link href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">
                  Credentials
                </Link>.
              </Typography>
            </li>
          </Box>
          <TextField
            autoFocus
            fullWidth
            label="YouTube Data API key"
            type="password"
            value={apiKeyInput}
            onChange={(event) => {
              setApiKeyInput(event.target.value);
              setApiKeyDialogError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitApiKey();
            }}
            error={Boolean(apiKeyDialogError)}
            helperText={apiKeyDialogError || "Kept in this browser session only; it is not saved permanently."}
            sx={{ mt: 2 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeApiKeyDialog}>Cancel</Button>
          <Button onClick={submitApiKey} variant="contained">Save and search</Button>
        </DialogActions>
      </Dialog>

      {/* Search results modal */}
      <Slide direction="down" in={open} mountOnEnter unmountOnExit>
        <Box
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            height: "100%",
            width: "100%",
            bgcolor: "primary.light",
            zIndex: 10,
            display: "flex",
            flexDirection: "column",
            boxShadow: 6,
            borderRadius: 2,
          }}
        >
          {/* Header */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              px: 2,
              py: 1.5,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Typography fontWeight={700}>
              {loading ? "Searching…" : `Results for “${query}”`}
            </Typography>

            <IconButton onClick={closeResults}>
              <CloseIcon />
            </IconButton>
          </Box>

          {/* Scrollable results */}
          <Box sx={{ p: 2, overflow: "auto", flex: 1 }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: 1.5,
              }}
            >
              {items.map((it) => {
                const vid = it.id.videoId;
                const thumb = it.snippet.thumbnails?.medium?.url;
                const href = vid ? `https://www.youtube.com/watch?v=${vid}` : "#";

                return (
                  <Card
                    key={`${vid}-${it.snippet.publishedAt}`}
                    component="a"
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      height: "100%",
                      cursor: href ? "pointer" : "default",
                      opacity: href ? 1 : 0.6,
                      textDecoration: "none",
                      "&:hover": {
                        boxShadow: href ? 3 : 1,
                      },
                    }}
                  >
                    <CardMedia
                      component="img"
                      image={thumb || ""}
                      alt={it.snippet.title ?? ""}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (vid) onOpenVideoModal(vid);
                      }}
                      sx={{
                        aspectRatio: "16 / 9",
                        bgcolor: "#f2f2f2",
                        display: thumb ? "block" : "none",
                      }}
                    />
                    {!thumb && (
                      <Box
                        sx={{
                          width: "100%",
                          aspectRatio: "16 / 9",
                          bgcolor: "#f2f2f2",
                          display: "grid",
                          placeItems: "center",
                          opacity: 0.7,
                        }}
                      >
                        No thumbnail
                      </Box>
                    )}
                    {/* Title and channel */}
                    <CardContent sx={{ p: 1.25 }}>
                      <Box sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                        {it.snippet.title}
                      </Box>
                      <Box sx={{ opacity: 0.7, mt: 0.75 }}>
                        {it.snippet.channelTitle}
                      </Box>
                    </CardContent>

                    <Box sx={{ flexGrow: 1 }} />
                    {/* Add to edit list button */}
                    <CardActions sx={{ p: 1.25, pt: 0 }}>
                      <Button
                        variant="contained"
                        fullWidth
                        onClick={(e) => {
                          e.preventDefault();
                          addToManifest(it);
                        }}
                      >
                        add
                      </Button>
                    </CardActions>
                  </Card>
                );
              })}
            </Box>
          </Box>
        </Box>
      </Slide>
    </>
  );
}
