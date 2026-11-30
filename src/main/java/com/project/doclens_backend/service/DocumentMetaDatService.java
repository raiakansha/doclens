package com.project.doclens_backend.service;


import com.project.doclens_backend.dto.DocumentResponseDto;
import com.project.doclens_backend.entity.DocumentMetadata;
import com.project.doclens_backend.entity.DocumentStatus;
import com.project.doclens_backend.entity.User;
import com.project.doclens_backend.exception.DocumentProcessingException;
import com.project.doclens_backend.exception.ResourceNotFoundException;
import com.project.doclens_backend.repository.DocumentMetaDataRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.modelmapper.ModelMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DocumentMetaDatService {

    private static final Logger logger = LoggerFactory.getLogger(DocumentMetaDatService.class);
    private final DocumentMetaDataRepository documentMetaDataRepository;
    private final ModelMapper modelMapper;
    private final JdbcTemplate jdbcTemplate;
    private final DocumentParserService documentParserService;
    private final DocumentIngestionService documentIngestionService;

    @Transactional
    public DocumentResponseDto uploadAndProcess(MultipartFile file, User user) throws DocumentProcessingException {

       String fileName =  file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
       String contentType = file.getContentType() != null ? file.getContentType() : "application/octat-stream";

       //DocumentMeta data create
        DocumentMetadata documentMetadata = DocumentMetadata.builder()
                .filename(fileName)
                .contentType(contentType)
                .status(DocumentStatus.UPLOADING)
                .fileSize(file.getSize())
                .user(user)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        //Save the documentMetadata
        documentMetadata = documentMetaDataRepository.save(documentMetadata);
        List<Document> parsedDocs = new ArrayList<>();
        int chunksCreated = 0;

        try{
            //parse the file
            parsedDocs = documentParserService.parse(file);
            //ingest service
            chunksCreated = documentIngestionService.ingest(documentMetadata, parsedDocs);

        }catch (DocumentProcessingException ex){
            logger.error("Error while processing file {} delete due to fail, {}", fileName, ex.getMessage());
            documentMetaDataRepository.delete(documentMetadata);
            throw ex;
        }

        return DocumentResponseDto.builder()
                .id(documentMetadata.getId())
                .fileName(documentMetadata.getFilename())
                .fileSize(documentMetadata.getFileSize())
                .fileType(documentMetadata.getContentType())
                .chunksCreated(chunksCreated)
                .status(documentMetadata.getStatus())
                .userId(user.getId())
                .message(documentMetadata.getStatus() == DocumentStatus.FAILED
                        ? documentMetadata.getErrorMessage()
                        : "Document Successfully processed.")
                .build();
    }

    public List<DocumentResponseDto> uploadMultipleDocuments(List<MultipartFile> files, User user) throws DocumentProcessingException {

        List<DocumentResponseDto> response = new ArrayList<>();
        for (MultipartFile file : files) {
            DocumentResponseDto result = this.uploadAndProcess(file, user);
            response.add(result);
        }

        return response;
    }

    public List<DocumentResponseDto> getAllDocuments() {
        List<DocumentMetadata> allDocuments = documentMetaDataRepository.findAllByOrderByCreatedAtDesc();
        return allDocuments.stream()
                .map(this::mapToResponseDto)
                .toList();
    }

    public DocumentResponseDto getDocumentById(UUID id) {
        DocumentMetadata documentMetadata = documentMetaDataRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));
        return mapToResponseDto(documentMetadata);
    }

    public List<DocumentResponseDto> getAllDocumentByUser(User user){
        List<DocumentMetadata> res =  documentMetaDataRepository.findByUserOrderByCreatedAtDesc(user);

        return res.stream()
                .map(this::mapToResponseDto)
                .toList();
    }

    private DocumentResponseDto mapToResponseDto(DocumentMetadata doc) {
        return DocumentResponseDto.builder()
                .id(doc.getId())
                .fileName(doc.getFilename())
                .fileSize(doc.getFileSize())
                .fileType(doc.getContentType())
                .chunksCreated(doc.getTotalChunks() != null ? doc.getTotalChunks() : (doc.getTotalPages() != null ? doc.getTotalPages() : 0))
                .status(doc.getStatus())
                .message(doc.getErrorMessage())
                .build();
    }

    @Transactional
    public void deleteDocument(UUID id) {
        DocumentMetadata documentMetadata = documentMetaDataRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));


        documentMetaDataRepository.delete(documentMetadata);
        //delete the vector entries
        try {
            String deleteVectorsSql = "DELETE FROM vector_store WHERE metadata->>'documentId' = ?";
            int deletedCount = jdbcTemplate.update(deleteVectorsSql, id.toString());
            logger.info("Deleted {} vector chunks for document id {} ", deletedCount, id);

        } catch (Exception e) {
            logger.warn("could not delete vectors from vector store directly: {}", e.getMessage());
        }

    }
}
