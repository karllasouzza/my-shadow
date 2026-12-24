package com.myshadow.appusage

import kotlin.math.abs

enum class FeedKind { SHORT_VIDEO, FEED }

/**
 * O que se sabe de um evento de rolagem. Não inclui nenhum texto da tela:
 * só a estrutura da lista que rolou.
 */
data class ScrollSample(
  /** Ids de recurso da lista e dos elementos que a contêm, sem o prefixo do pacote. */
  val viewIds: List<String>,
  val fromIndex: Int,
  val toIndex: Int,
  val itemCount: Int,
  val deltaX: Int,
  val deltaY: Int,
  /** Quanto da altura da tela a lista ocupa, de 0 a 1. */
  val heightRatio: Float,
  /** Esta mesma lista já foi reconhecida como de vídeos curtos. */
  val knownVideoList: Boolean,
)

/** [videoIndex] só existe quando um vídeo está parado na tela. */
data class FeedMatch(val kind: FeedKind, val videoIndex: Int?)

/**
 * Decide se uma rolagem é de feed infinito.
 *
 * Os ids dos apps mudam sem aviso, então eles são só um atalho. A regra que
 * sustenta a detecção é a forma: vídeo curto é uma lista vertical, quase da
 * altura da tela, que mostra um item por vez.
 */
object FeedClassifier {
  private val SHORT_VIDEO_IDS = setOf(
    "clips_viewer_view_pager", // Instagram Reels
    "reel_recycler", // YouTube Shorts
    "shorts_player_container",
  )
  private const val MIN_VIDEO_HEIGHT = 0.6f
  private const val MIN_FEED_HEIGHT = 0.5f

  /**
   * [hasTextField] só é chamado quando a resposta depende dele, porque percorre a
   * janela. Campo de texto na tela indica conversa, comentários ou busca.
   */
  fun classify(sample: ScrollSample, hasTextField: () -> Boolean): FeedMatch? {
    val horizontal = abs(sample.deltaX) > abs(sample.deltaY)
    if (horizontal) return null

    val oneItem = sample.fromIndex >= 0 && sample.fromIndex == sample.toIndex
    if (sample.knownVideoList || sample.viewIds.any { it in SHORT_VIDEO_IDS }) {
      return FeedMatch(FeedKind.SHORT_VIDEO, sample.fromIndex.takeIf { oneItem })
    }

    // Sem deslocamento informado não dá para saber se é um carrossel de lado.
    if (sample.deltaY == 0) return null

    if (oneItem && sample.itemCount != 1 && sample.heightRatio >= MIN_VIDEO_HEIGHT) {
      return FeedMatch(FeedKind.SHORT_VIDEO, sample.fromIndex)
    }
    if (sample.heightRatio >= MIN_FEED_HEIGHT && !hasTextField()) {
      return FeedMatch(FeedKind.FEED, null)
    }
    return null
  }
}
